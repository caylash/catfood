#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <objidl.h>
#include <gdiplus.h>
#include <new>
#include <stdio.h>
#include "mob_overlay.h"
using namespace Gdiplus;
static SRWLOCK graphics_lock=SRWLOCK_INIT;
static ULONG_PTR graphics_token;
static unsigned graphics_refs;
struct draw_image { volatile LONG refs;volatile LONG* count;Bitmap* bitmap;int width,height; };
/* The decoder needs only a bounded read/seek/stat stream, with no filesystem or
 * COM activation. Its lifetime covers the synchronous pixel copy below. */
class MemoryStream final:public IStream {
    const BYTE* bytes;ULONG length,position;volatile LONG refs;
public:
    MemoryStream(const void* data,ULONG size):bytes((const BYTE*)data),length(size),position(0),refs(1){}
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id,void** result) override {if(!result)return E_POINTER;*result=NULL;if(IsEqualIID(id,__uuidof(IUnknown))||IsEqualIID(id,__uuidof(IStream))||IsEqualIID(id,__uuidof(ISequentialStream))){*result=static_cast<IStream*>(this);AddRef();return S_OK;}return E_NOINTERFACE;}
    ULONG STDMETHODCALLTYPE AddRef() override{return (ULONG)InterlockedIncrement(&refs);}
    ULONG STDMETHODCALLTYPE Release() override{return (ULONG)InterlockedDecrement(&refs);}
    HRESULT STDMETHODCALLTYPE Read(void* output,ULONG count,ULONG* read) override{if(!output&&count)return STG_E_INVALIDPOINTER;ULONG size=min(count,length-position);if(size)memcpy(output,bytes+position,size);position+=size;if(read)*read=size;return size==count?S_OK:S_FALSE;}
    HRESULT STDMETHODCALLTYPE Write(const void*,ULONG,ULONG*) override{return STG_E_ACCESSDENIED;}
    HRESULT STDMETHODCALLTYPE Seek(LARGE_INTEGER move,DWORD origin,ULARGE_INTEGER* current) override {LONGLONG base=origin==STREAM_SEEK_SET?0:origin==STREAM_SEEK_CUR?position:origin==STREAM_SEEK_END?length:-1;if(base<0||move.QuadPart< -base||move.QuadPart>(LONGLONG)length-base)return STG_E_INVALIDFUNCTION;position=(ULONG)(base+move.QuadPart);if(current)current->QuadPart=position;return S_OK;}
    HRESULT STDMETHODCALLTYPE SetSize(ULARGE_INTEGER) override{return STG_E_ACCESSDENIED;}
    HRESULT STDMETHODCALLTYPE CopyTo(IStream*,ULARGE_INTEGER,ULARGE_INTEGER*,ULARGE_INTEGER*) override{return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE Commit(DWORD) override{return S_OK;}
    HRESULT STDMETHODCALLTYPE Revert() override{return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE LockRegion(ULARGE_INTEGER,ULARGE_INTEGER,DWORD) override{return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE UnlockRegion(ULARGE_INTEGER,ULARGE_INTEGER,DWORD) override{return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE Stat(STATSTG* info,DWORD) override{if(!info)return STG_E_INVALIDPOINTER;ZeroMemory(info,sizeof(*info));info->type=STGTY_STREAM;info->cbSize.QuadPart=length;info->grfMode=STGM_READ;return S_OK;}
    HRESULT STDMETHODCALLTYPE Clone(IStream**) override{return E_NOTIMPL;}
};
int drawing_graphics_start(void){AcquireSRWLockExclusive(&graphics_lock);if(!graphics_refs){GdiplusStartupInput input;if(GdiplusStartup(&graphics_token,&input,NULL)!=Ok){ReleaseSRWLockExclusive(&graphics_lock);return 0;}}graphics_refs++;ReleaseSRWLockExclusive(&graphics_lock);return 1;}
void drawing_graphics_stop(void){AcquireSRWLockExclusive(&graphics_lock);if(graphics_refs&&!--graphics_refs){GdiplusShutdown(graphics_token);graphics_token=0;}ReleaseSRWLockExclusive(&graphics_lock);}
void drawing_image_retain(draw_image* image){if(image)InterlockedIncrement(&image->refs);}
void drawing_image_release(draw_image* image){if(!image||InterlockedDecrement(&image->refs))return;delete image->bitmap;if(image->count)InterlockedDecrement(image->count);HeapFree(GetProcessHeap(),0,image);drawing_graphics_stop();}
void drawing_image_size(draw_image* image,int* width,int* height){*width=image->width;*height=image->height;}
draw_image* drawing_image_load(const void* bytes,size_t length,volatile LONG* count,const char** error){
    const unsigned char* p=(const unsigned char*)bytes;
    if(length<8||length>1048576||!((p[0]==137&&!memcmp(p+1,"PNG\r\n\032\n",7))||(p[0]==255&&p[1]==216&&p[2]==255)||(p[0]=='B'&&p[1]=='M'))){*error="expected PNG, JPEG or BMP bytes of at most 1 MiB";return NULL;}
    if(!drawing_graphics_start()){*error="image decoder unavailable";return NULL;}
    MemoryStream stream(bytes,(ULONG)length);draw_image* result=NULL;
    {
        Image source(&stream,FALSE);UINT width=source.GetWidth(),height=source.GetHeight();
        if(source.GetLastStatus()==Ok&&width&&height&&width<=2048&&height<=2048&&(UINT64)width*height<=1048576){
            Bitmap* bitmap=new Bitmap(width,height,PixelFormat32bppPARGB);
            if(bitmap&&bitmap->GetLastStatus()==Ok){Graphics graphics(bitmap);graphics.SetInterpolationMode(InterpolationModeNearestNeighbor);graphics.SetPixelOffsetMode(PixelOffsetModeHalf);if(graphics.DrawImage(&source,0,0,width,height)==Ok){result=(draw_image*)HeapAlloc(GetProcessHeap(),HEAP_ZERO_MEMORY,sizeof(draw_image));if(result){result->refs=1;result->count=count;result->bitmap=bitmap;result->width=(int)width;result->height=(int)height;if(count)InterlockedIncrement(count);bitmap=NULL;}}}delete bitmap;
        }
    }
    if(!result){*error="invalid image or image dimensions exceed 2048 per side / 1 megapixel";drawing_graphics_stop();}return result;
}
void drawing_frame_retain(const mob_frame* frame){for(int i=0;i<frame->drawing_count;i++)drawing_image_retain(frame->drawing[i].image);}
void drawing_frame_release(const mob_frame* frame){for(int i=0;i<frame->drawing_count;i++)drawing_image_release(frame->drawing[i].image);}
static HFONT drawing_font(int size){return size?CreateFontW(-size,0,0,0,FW_NORMAL,FALSE,FALSE,FALSE,DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,ANTIALIASED_QUALITY,DEFAULT_PITCH,L"Segoe UI"):NULL;}
int drawing_measure(const wchar_t* text,int length,int size,int* width,int* height){HDC dc=CreateCompatibleDC(NULL);if(!dc)return 0;HFONT font=drawing_font(size);HGDIOBJ previous=SelectObject(dc,font?(HGDIOBJ)font:GetStockObject(DEFAULT_GUI_FONT));SIZE extent;TEXTMETRICW metrics;int ok=GetTextExtentPoint32W(dc,text,length,&extent)&&GetTextMetricsW(dc,&metrics);if(ok){*width=extent.cx;*height=metrics.tmHeight;}SelectObject(dc,previous);if(font)DeleteObject(font);DeleteDC(dc);return ok;}
static Color color(COLORREF value,int alpha){return Color((BYTE)alpha,GetRValue(value),GetGValue(value),GetBValue(value));}
static void text(Graphics& graphics,HDC dc,const wchar_t* value,int length,int x,int y,int size,int align,Color ink){
    HFONT handle=drawing_font(size);HGDIOBJ previous=SelectObject(dc,handle?(HGDIOBJ)handle:GetStockObject(DEFAULT_GUI_FONT));LOGFONTW description;GetObjectW(GetCurrentObject(dc,OBJ_FONT),sizeof(description),&description);
    Font selected(dc,&description);FontFamily family;selected.GetFamily(&family);Font font(&family,(REAL)(size?size:description.lfHeight?abs(description.lfHeight):12),FontStyleRegular,UnitPixel);SolidBrush brush(ink);StringFormat format(StringFormat::GenericTypographic());format.SetFormatFlags(format.GetFormatFlags()|StringFormatFlagsMeasureTrailingSpaces|StringFormatFlagsNoClip);
    SIZE extent={0};GetTextExtentPoint32W(dc,value,length,&extent);if(align==1)x-=extent.cx/2;else if(align==2)x-=extent.cx;
    graphics.DrawString(value,length,&font,PointF((REAL)x,(REAL)y),&format,&brush);SelectObject(dc,previous);if(handle)DeleteObject(handle);
}
void drawing_render(void* pixels,int width,int height,const mob_frame* frame){
    Bitmap surface(width,height,width*4,PixelFormat32bppPARGB,(BYTE*)pixels);Graphics graphics(&surface);graphics.Clear(Color(0,0,0,0));graphics.SetSmoothingMode(SmoothingModeAntiAlias);graphics.SetTextRenderingHint(TextRenderingHintAntiAliasGridFit);
    HDC dc=CreateCompatibleDC(NULL);if(!dc)return;
    for(int i=0;i<frame->count;i++){const mob_box* b=&frame->boxes[i];Pen pen(Color(255,0,220,255),2);graphics.DrawRectangle(&pen,(REAL)b->left,(REAL)b->top,(REAL)(b->right-b->left),(REAL)(b->bottom-b->top));wchar_t label[32];int n=swprintf_s(label,32,L"%.1f m",b->distance);text(graphics,dc,label,n,(int)b->left,max(0,(int)b->top-16),0,0,Color(255,180,245,255));}
    for(int i=0;i<frame->drawing_count;i++){
        const draw_command* c=&frame->drawing[i];if(!c->alpha)continue;Color ink=color(c->color,c->alpha);Pen pen(ink,(REAL)c->width);SolidBrush brush(ink);REAL x=(REAL)c->x,y=(REAL)c->y,w=(REAL)(c->x2-c->x),h=(REAL)(c->y2-c->y);
        if(c->kind==0)graphics.DrawLine(&pen,x,y,(REAL)c->x2,(REAL)c->y2);
        else if(c->kind==1){if(c->filled)graphics.FillRectangle(&brush,x,y,w,h);else graphics.DrawRectangle(&pen,x,y,w,h);}
        else if(c->kind==2)text(graphics,dc,c->text,c->length,c->x,c->y,c->size,c->align,ink);
        else if(c->kind==3){REAL r=(REAL)c->radius;if(c->filled)graphics.FillEllipse(&brush,x-r,y-r,2*r,2*r);else graphics.DrawEllipse(&pen,x-r,y-r,2*r,2*r);}
        else if(c->kind==4){REAL d=(REAL)(2*c->radius);GraphicsPath path;path.AddArc(x,y,d,d,180,90);path.AddArc(x+w-d,y,d,d,270,90);path.AddArc(x+w-d,y+h-d,d,d,0,90);path.AddArc(x,y+h-d,d,d,90,90);path.CloseFigure();if(c->filled)graphics.FillPath(&brush,&path);else graphics.DrawPath(&pen,&path);}
        else if(c->kind==5){SolidBrush background(color(c->background,c->alpha));graphics.FillRectangle(&background,x,y,w,h);if(c->value>0)graphics.FillRectangle(&brush,x,y,(REAL)(w*c->value),h);}
        else if(c->kind==6){Point points[32];for(int k=0;k<c->points_count;k++)points[k]=Point(c->points[k].x,c->points[k].y);if(c->filled)graphics.FillPolygon(&brush,points,c->points_count);else graphics.DrawPolygon(&pen,points,c->points_count);}
        else if(c->kind==7){REAL r=(REAL)c->radius;graphics.DrawArc(&pen,x-r,y-r,2*r,2*r,(REAL)c->start,(REAL)c->sweep);}
        else if(c->kind==8&&c->image){ImageAttributes attributes;ColorMatrix matrix={{{1,0,0,0,0},{0,1,0,0,0},{0,0,1,0,0},{0,0,0,(REAL)c->alpha/255,0},{0,0,0,0,1}}};attributes.SetColorMatrix(&matrix);attributes.SetWrapMode(WrapModeTileFlipXY);InterpolationMode interpolation=graphics.GetInterpolationMode();PixelOffsetMode offset=graphics.GetPixelOffsetMode();graphics.SetInterpolationMode(InterpolationModeNearestNeighbor);graphics.SetPixelOffsetMode(PixelOffsetModeHalf);graphics.DrawImage(c->image->bitmap,RectF(x,y,w,h),0,0,(REAL)c->image->width,(REAL)c->image->height,UnitPixel,&attributes);graphics.SetInterpolationMode(interpolation);graphics.SetPixelOffsetMode(offset);}
    }
    DeleteDC(dc);graphics.Flush(FlushIntentionSync);
}
