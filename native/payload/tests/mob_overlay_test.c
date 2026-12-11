#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include "../mob_overlay.h"
unsigned long long catfood_image_base=0;
static HWND overlay_window;

static void check(int ok,const char* message) { if(!ok){fprintf(stderr,"%s\n",message);ExitProcess(1);} }
static void rich_pixels(void* pixels,const char* preview){
    check(drawing_graphics_start(),"Graphics startup failed");
    mob_frame frame={0};frame.width=800;frame.height=600;frame.drawing_count=9;
    for(int i=0;i<9;i++){frame.drawing[i].alpha=255;frame.drawing[i].width=1;}
    draw_command* c=frame.drawing;
    c[0].kind=1;c[0].x=10;c[0].y=10;c[0].x2=60;c[0].y2=60;c[0].filled=1;c[0].color=RGB(0,0,0);
    c[1].kind=1;c[1].x=80;c[1].y=10;c[1].x2=120;c[1].y2=60;c[1].filled=1;c[1].color=RGB(255,0,0);c[1].alpha=128;
    c[2].kind=3;c[2].x=200;c[2].y=100;c[2].radius=20;c[2].filled=1;c[2].color=RGB(0,255,255);
    c[3].kind=4;c[3].x=250;c[3].y=80;c[3].x2=310;c[3].y2=120;c[3].radius=12;c[3].filled=1;c[3].color=RGB(255,255,0);
    c[4].kind=5;c[4].x=320;c[4].y=80;c[4].x2=420;c[4].y2=100;c[4].value=.25;c[4].color=RGB(0,255,0);c[4].background=RGB(32,32,32);
    c[5].kind=6;c[5].points_count=3;c[5].points[0]=(POINT){440,80};c[5].points[1]=(POINT){480,80};c[5].points[2]=(POINT){460,120};c[5].filled=1;c[5].color=RGB(255,0,255);
    unsigned char bmp[62]={0};bmp[0]='B';bmp[1]='M';bmp[2]=62;bmp[10]=54;bmp[14]=40;bmp[18]=2;bmp[22]=1;bmp[26]=1;bmp[28]=24;bmp[56]=255;bmp[57]=255;
    volatile LONG images=0;const char* error=NULL;draw_image* image=drawing_image_load(bmp,sizeof(bmp),&images,&error);check(image!=NULL,error?error:"BMP decode failed");
    int width,height;drawing_image_size(image,&width,&height);check(width==2&&height==1&&images==1,"Decoded image dimensions/ownership incorrect");
    c[6].kind=8;c[6].x=500;c[6].y=80;c[6].x2=540;c[6].y2=100;c[6].image=image;c[6].alpha=128;
    c[7].kind=7;c[7].x=600;c[7].y=100;c[7].radius=20;c[7].start=0;c[7].sweep=180;c[7].width=3;c[7].color=RGB(255,255,255);
    c[8].kind=2;c[8].x=24;c[8].y=160;c[8].size=24;c[8].length=10;c[8].color=RGB(255,255,255);wcscpy_s(c[8].text,256,L"Catfood 59");
    drawing_frame_retain(&frame);drawing_image_release(image);drawing_render(pixels,800,600,&frame);
    DWORD* p=pixels;
    check(p[30*800+30]==0xff000000,"Opaque black must remain visible in the alpha surface");
    check(p[30*800+100]==0x80800000,"Opacity must produce premultiplied alpha");
    check(p[100*800+200]==0xff00ffff&&p[65*800+200]==0,"Circle fill/bounds incorrect");
    check(p[100*800+280]==0xffffff00&&p[80*800+250]==0,"Rounded rectangle corners incorrect");
    check(p[90*800+330]==0xff00ff00&&p[90*800+380]==0xff202020,"Progress fill/value incorrect");
    check(p[90*800+460]==0xffff00ff,"Polygon fill missing");
    check(p[90*800+510]==0x80800000&&p[90*800+530]==0x80000080,"Image alpha/color missing");
    int ink=0;for(int y=98;y<124;y++)for(int x=576;x<624;x++)ink+=(p[y*800+x]>>24)!=0;check(ink>20,"Arc missing");
    ink=0;for(int y=160;y<200;y++)for(int x=24;x<200;x++)ink+=(p[y*800+x]>>24)!=0;check(ink>80,"Sized text missing");
    if(preview){char filename[2048];sprintf_s(filename,2048,"%s-rich.bmp",preview);FILE* file=NULL;fopen_s(&file,filename,"wb");check(file!=NULL,"Could not save rich preview");BITMAPFILEHEADER header={0};BITMAPINFOHEADER info={0};header.bfType=0x4d42;header.bfOffBits=sizeof(header)+sizeof(info);header.bfSize=header.bfOffBits+800*600*4;info.biSize=sizeof(info);info.biWidth=800;info.biHeight=-600;info.biPlanes=1;info.biBitCount=32;fwrite(&header,sizeof(header),1,file);fwrite(&info,sizeof(info),1,file);fwrite(pixels,800*600*4,1,file);fclose(file);}
    drawing_frame_release(&frame);check(images==0,"Frame image ownership leaked");
    frame.drawing_count=0;drawing_render(pixels,800,600,&frame);for(int i=0;i<800*600;i++)check(p[i]==0,"Alpha frame replacement left stale pixels");
    int a,b,large;check(drawing_measure(L"Catfood",7,16,&a,&b)&&drawing_measure(L"Catfood",7,32,&large,&height)&&large>a&&height>b,"Sized text measurement failed");
    check(!drawing_image_load("not an image",12,&images,&error),"Invalid image accepted");
    drawing_graphics_stop();puts("Alpha, curves, polygons, progress, images and sized text pixels passed");
}
static BOOL CALLBACK count_windows(HWND window,LPARAM value) {
    DWORD pid=0;GetWindowThreadProcessId(window,&pid);
    wchar_t name[128];GetClassNameW(window,name,128);
    if(pid==GetCurrentProcessId()&&!wcsncmp(name,L"CatfoodMobOverlay_",18)){
        LONG_PTR style=GetWindowLongPtrW(window,GWL_EXSTYLE);
        LONG_PTR required=WS_EX_LAYERED|WS_EX_TRANSPARENT|WS_EX_NOACTIVATE|WS_EX_TOOLWINDOW;
        check((style&required)==required,"Overlay must be click-through and non-activating");
        overlay_window=window;
        ++*(int*)value;
    }
    return TRUE;
}
int main(int argc,char** argv) {
    check(!mob_overlay_game_focused(),"A test process without a game window must not report game focus");
    mob_frame frame={800,600,2,{{200,180,280,420,12.3},{480,240,520,360,25.7}}};
    frame.drawing_count=4;
    frame.drawing[0]=(draw_command){0,20,20,120,20,2,0,0,RGB(255,0,0)};
    frame.drawing[1]=(draw_command){1,20,40,120,80,1,1,0,RGB(0,255,64)};
    frame.drawing[2]=(draw_command){2,20,100,0,0,1,0,7,RGB(255,255,255),L"Catfood"};
    frame.drawing[3]=(draw_command){1,20,140,120,160,1,1,0,RGB(0,0,0)};
    BITMAPINFO info={0};info.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);info.bmiHeader.biWidth=800;info.bmiHeader.biHeight=-600;info.bmiHeader.biPlanes=1;info.bmiHeader.biBitCount=32;info.bmiHeader.biCompression=BI_RGB;
    void* pixels=NULL;HDC dc=CreateCompatibleDC(NULL);HBITMAP bitmap=CreateDIBSection(dc,&info,DIB_RGB_COLORS,&pixels,NULL,0);
    check(dc&&bitmap,"Could not create test surface");HGDIOBJ old=SelectObject(dc,bitmap);mob_overlay_draw(dc,&frame);GdiFlush();
    check(GetPixel(dc,200,300)==RGB(0,220,255),"Missing cyan box border");
    check(GetPixel(dc,10,10)==RGB(0,0,0),"Background must use transparent color key");
    int text=0;for(int y=164;y<180;y++)for(int x=200;x<270;x++)text+=GetPixel(dc,x,y)!=RGB(0,0,0);
    check(text>10,"Distance label was not painted");
    check(GetPixel(dc,60,20)==RGB(255,0,0),"Missing custom line");
    check(GetPixel(dc,60,60)==RGB(0,255,64),"Missing filled custom box");
    check(GetPixel(dc,60,150)==RGB(1,1,1),"Black drawing color must remain visible");
    text=0;for(int y=100;y<120;y++)for(int x=20;x<120;x++)text+=GetPixel(dc,x,y)!=RGB(0,0,0);
    check(text>10,"Custom text was not painted");
    frame.drawing_count=7;
    for(int i=0;i<3;i++){
        frame.drawing[4+i]=(draw_command){2,400,220+30*i,0,0,1,0,5,RGB(255,255,255),L"Align"};
        frame.drawing[4+i].align=i;
    }
    HGDIOBJ font=SelectObject(dc,GetStockObject(DEFAULT_GUI_FONT));SIZE extent={0};
    check(GetTextExtentPoint32W(dc,L"Align",5,&extent),"Could not measure alignment reference");SelectObject(dc,font);
    UINT unusual_align=TA_RIGHT|TA_BOTTOM|TA_UPDATECP;SetTextAlign(dc,unusual_align);
    mob_overlay_draw(dc,&frame);GdiFlush();
    check(GetTextAlign(dc)==unusual_align,"Drawing must restore the caller's text alignment");
    int minimum[3]={800,800,800},maximum[3]={0,0,0};
    for(int i=0;i<3;i++){
        int ink=0;
        for(int y=220+30*i;y<240+30*i;y++)for(int x=330;x<460;x++)if(GetPixel(dc,x,y)!=RGB(0,0,0)){
            ink++;if(x<minimum[i])minimum[i]=x;if(x>maximum[i])maximum[i]=x;
        }
        check(ink>10,"Aligned text was not painted");
    }
    check(abs((minimum[0]-minimum[1])*2-extent.cx)<=1,"Center alignment must anchor at the text midpoint");
    check(abs(minimum[0]-minimum[2]-extent.cx)<=1,"Right alignment must anchor at the text end");
    check(maximum[0]-minimum[0]==maximum[1]-minimum[1]&&maximum[0]-minimum[0]==maximum[2]-minimum[2],"Alignment changed text shape");
    SetTextAlign(dc,TA_LEFT|TA_TOP);
    if(argc>1){
        FILE* file=NULL;fopen_s(&file,argv[1],"wb");check(file!=NULL,"Could not save preview");
        BITMAPFILEHEADER header={0};header.bfType=0x4d42;header.bfOffBits=sizeof(header)+sizeof(info.bmiHeader);header.bfSize=header.bfOffBits+800*600*4;
        fwrite(&header,sizeof(header),1,file);fwrite(&info.bmiHeader,sizeof(info.bmiHeader),1,file);fwrite(pixels,800*600*4,1,file);fclose(file);
    }
    frame.drawing_count=0;mob_overlay_draw(dc,&frame);GdiFlush();
    check(GetPixel(dc,60,60)==RGB(0,0,0),"Replaced drawing frame left stale pixels");frame.drawing_count=4;
    rich_pixels(pixels,argc>1?argv[1]:NULL);
    SelectObject(dc,old);DeleteObject(bitmap);DeleteDC(dc);
    DWORD baseline=GetGuiResources(GetCurrentProcess(),GR_GDIOBJECTS);
    for(int i=0;i<8;i++){
        mob_overlay* overlay=mob_overlay_create(i%2);check(overlay!=NULL,"Overlay startup failed");int count=0;EnumWindows(count_windows,(LPARAM)&count);check(count==1,"Overlay window was not created");
        for(int paint=0;paint<12;paint++){
            frame.width=(paint/3)%2?640:800;frame.height=(paint/3)%2?480:600;
            mob_overlay_update(overlay,&frame);
            check(SetWindowPos(overlay_window,NULL,0,0,frame.width,frame.height,SWP_NOZORDER|SWP_NOACTIVATE),"Could not resize hidden test overlay");
            InvalidateRect(overlay_window,NULL,FALSE);SendMessageW(overlay_window,WM_PAINT,0,0);
        }
        mob_overlay_destroy(overlay);
    }
    int count=0;EnumWindows(count_windows,(LPARAM)&count);check(count==0,"Overlay windows survived cleanup");
    check(GetGuiResources(GetCurrentProcess(),GR_GDIOBJECTS)<=baseline+2,"GDI resources leaked");
    puts("Overlay pixels, labels, repeated paints/resizes and resource cleanup passed");return 0;
}

