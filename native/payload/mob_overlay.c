#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include "mob_overlay.h"
extern unsigned long long catfood_image_base;
extern void* catfood_tls_attach(HMODULE);
extern void catfood_tls_detach(HMODULE,void*);

struct mob_overlay {
    HANDLE thread,stop,ready;
    SRWLOCK lock;
    HWND window;
    mob_frame frame;
    ULONGLONG updated,revision;
    HDC memory;
    HBITMAP bitmap;
    HGDIOBJ original_bitmap;
    void* pixels;
    int width,height,alpha;
};
static int overlay_surface(mob_overlay* overlay,HDC dc,int width,int height) {
    if(width<=0||height<=0||(double)width*height>33554432)return 0;
    if(overlay->bitmap&&overlay->width==width&&overlay->height==height)return 1;
    if(!overlay->memory)overlay->memory=CreateCompatibleDC(dc);
    if(!overlay->memory)return 0;
    BITMAPINFO info={0};info.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);info.bmiHeader.biWidth=width;info.bmiHeader.biHeight=-height;info.bmiHeader.biPlanes=1;info.bmiHeader.biBitCount=32;info.bmiHeader.biCompression=BI_RGB;
    void* pixels=NULL;HBITMAP bitmap=CreateDIBSection(dc,&info,DIB_RGB_COLORS,&pixels,NULL,0);if(!bitmap)return 0;
    HGDIOBJ previous=SelectObject(overlay->memory,bitmap);
    if(!previous||previous==HGDI_ERROR){DeleteObject(bitmap);return 0;}
    if(overlay->bitmap)DeleteObject(overlay->bitmap);else overlay->original_bitmap=previous;
    overlay->bitmap=bitmap;overlay->pixels=pixels;overlay->width=width;overlay->height=height;return 1;
}
static int is_game_window(HWND window) {
    DWORD pid=0;GetWindowThreadProcessId(window,&pid);
    if(pid!=GetCurrentProcessId()||!IsWindowVisible(window))return 0;
    wchar_t name[64];if(!GetClassNameW(window,name,64))return 0;
    return !wcscmp(name,L"LWJGL")||!wcscmp(name,L"GLFW30");
}
int mob_overlay_game_focused(void) { return is_game_window(GetForegroundWindow()); }
static BOOL CALLBACK game_window(HWND window,LPARAM value) {
    if(!is_game_window(window))return TRUE;
    *(HWND*)value=window;return FALSE;
}
void mob_overlay_draw(HDC dc,const mob_frame* frame) {
    UINT old_align=SetTextAlign(dc,TA_LEFT|TA_TOP);
    RECT bounds={0,0,frame->width,frame->height};
    FillRect(dc,&bounds,(HBRUSH)GetStockObject(BLACK_BRUSH));
    HPEN pen=CreatePen(PS_SOLID,2,RGB(0,220,255));HGDIOBJ old_pen=SelectObject(dc,pen),old_brush=SelectObject(dc,GetStockObject(NULL_BRUSH));
    HGDIOBJ old_font=SelectObject(dc,GetStockObject(DEFAULT_GUI_FONT));SetTextColor(dc,RGB(180,245,255));SetBkMode(dc,TRANSPARENT);
    for(int i=0;i<frame->count;i++){
        const mob_box* box=&frame->boxes[i];
        Rectangle(dc,(int)box->left,(int)box->top,(int)box->right,(int)box->bottom);
        wchar_t text[32];int count=swprintf_s(text,32,L"%.1f m",box->distance);
        TextOutW(dc,(int)box->left,max(0,(int)box->top-16),text,count);
    }
    SelectObject(dc,old_font);SelectObject(dc,old_brush);SelectObject(dc,old_pen);DeleteObject(pen);
    old_font=SelectObject(dc,GetStockObject(DEFAULT_GUI_FONT));
    for(int i=0;i<frame->drawing_count;i++){
        const draw_command* cmd=&frame->drawing[i];
        COLORREF color=cmd->color?cmd->color:RGB(1,1,1);
        if(cmd->kind==2){SetTextAlign(dc,TA_TOP|(cmd->align==1?TA_CENTER:cmd->align==2?TA_RIGHT:TA_LEFT));SetTextColor(dc,color);TextOutW(dc,cmd->x,cmd->y,cmd->text,cmd->length);continue;}
        pen=CreatePen(PS_SOLID,cmd->width,color);old_pen=SelectObject(dc,pen);
        HBRUSH brush=cmd->filled?CreateSolidBrush(color):NULL;
        old_brush=SelectObject(dc,brush?(HGDIOBJ)brush:GetStockObject(NULL_BRUSH));
        if(cmd->kind==0){MoveToEx(dc,cmd->x,cmd->y,NULL);LineTo(dc,cmd->x2,cmd->y2);}
        else Rectangle(dc,cmd->x,cmd->y,cmd->x2,cmd->y2);
        SelectObject(dc,old_brush);SelectObject(dc,old_pen);if(brush)DeleteObject(brush);DeleteObject(pen);
    }
    SelectObject(dc,old_font);
    SetTextAlign(dc,old_align);
}
static LRESULT CALLBACK overlay_proc(HWND window,UINT message,WPARAM w,LPARAM l) {
    mob_overlay* overlay=(mob_overlay*)GetWindowLongPtrW(window,GWLP_USERDATA);
    if(message==WM_NCCREATE){overlay=(mob_overlay*)((CREATESTRUCTW*)l)->lpCreateParams;SetWindowLongPtrW(window,GWLP_USERDATA,(LONG_PTR)overlay);}
    if(message==WM_NCHITTEST)return HTTRANSPARENT;
    if(message==WM_MOUSEACTIVATE)return MA_NOACTIVATE;
    if(message==WM_ERASEBKGND)return 1;
    if(message==WM_PAINT&&overlay){
        PAINTSTRUCT paint;HDC dc=BeginPaint(window,&paint);RECT bounds;GetClientRect(window,&bounds);
        mob_frame frame;AcquireSRWLockShared(&overlay->lock);frame=overlay->frame;drawing_frame_retain(&frame);ReleaseSRWLockShared(&overlay->lock);
        if(overlay_surface(overlay,dc,bounds.right,bounds.bottom)){
            if(frame.width==bounds.right&&frame.height==bounds.bottom){
                if(overlay->alpha)drawing_render(overlay->pixels,bounds.right,bounds.bottom,&frame);
                else mob_overlay_draw(overlay->memory,&frame);
            }else ZeroMemory(overlay->pixels,(size_t)bounds.right*bounds.bottom*4);
            SIZE size={bounds.right,bounds.bottom};POINT source={0,0};BLENDFUNCTION blend={AC_SRC_OVER,0,255,AC_SRC_ALPHA};
            if(overlay->alpha)UpdateLayeredWindow(window,NULL,NULL,&size,overlay->memory,&source,0,&blend,ULW_ALPHA);
            else BitBlt(dc,0,0,bounds.right,bounds.bottom,overlay->memory,0,0,SRCCOPY);
        }
        drawing_frame_release(&frame);EndPaint(window,&paint);return 0;
    }
    return DefWindowProcW(window,message,w,l);
}
static DWORD WINAPI overlay_thread(void* parameter) {
    mob_overlay* overlay=(mob_overlay*)parameter;
    HMODULE image=(HMODULE)(uintptr_t)catfood_image_base;
    void* tls=image?catfood_tls_attach(image):NULL;
    if(image&&!tls){SetEvent(overlay->ready);return 1;}
    if(overlay->alpha&&!drawing_graphics_start()){SetEvent(overlay->ready);if(image)catfood_tls_detach(image,tls);return 1;}
    /* Physical client pixels must match the game's projection viewport on scaled displays. */
    typedef HANDLE (WINAPI *set_dpi_fn)(HANDLE);
    set_dpi_fn set_dpi=(set_dpi_fn)GetProcAddress(GetModuleHandleW(L"user32.dll"),"SetThreadDpiAwarenessContext");
    HANDLE old_dpi=set_dpi?set_dpi((HANDLE)-4):NULL;
    wchar_t class_name[80];swprintf_s(class_name,80,L"CatfoodMobOverlay_%lu",GetCurrentThreadId());
    HINSTANCE instance=GetModuleHandleW(NULL);
    WNDCLASSEXW type={0};type.cbSize=sizeof(type);type.hInstance=instance;type.lpfnWndProc=overlay_proc;type.lpszClassName=class_name;
    if(RegisterClassExW(&type)){
        overlay->window=CreateWindowExW(WS_EX_LAYERED|WS_EX_TRANSPARENT|WS_EX_TOOLWINDOW|WS_EX_NOACTIVATE|WS_EX_TOPMOST,class_name,L"Catfood Mob Overlay",WS_POPUP,0,0,1,1,NULL,NULL,instance,overlay);
        if(overlay->window&&!overlay->alpha)SetLayeredWindowAttributes(overlay->window,RGB(0,0,0),255,LWA_COLORKEY);
    }
    SetEvent(overlay->ready);
    HWND target=NULL;ULONGLONG next_scan=0,painted_revision=0;
    RECT previous_rect={0};POINT previous_origin={0};int visible=0;
    while(overlay->window&&WaitForSingleObject(overlay->stop,0)!=WAIT_OBJECT_0){
        MsgWaitForMultipleObjects(1,&overlay->stop,FALSE,16,QS_ALLINPUT);
        MSG message;while(PeekMessageW(&message,NULL,0,0,PM_REMOVE)){TranslateMessage(&message);DispatchMessageW(&message);}
        ULONGLONG now=GetTickCount64();
        if(now>=next_scan||(target&&!IsWindow(target))){target=NULL;EnumWindows(game_window,(LPARAM)&target);next_scan=now+250;}
        mob_frame frame;ULONGLONG updated,revision;
        AcquireSRWLockShared(&overlay->lock);frame=overlay->frame;updated=overlay->updated;revision=overlay->revision;ReleaseSRWLockShared(&overlay->lock);
        RECT rect={0};POINT origin={0};
        int show=target&&GetForegroundWindow()==target&&!IsIconic(target)&&(frame.count>0||frame.drawing_count>0)&&now-updated<300;
        if(show){
            GetClientRect(target,&rect);ClientToScreen(target,&origin);
            show=rect.right==frame.width&&rect.bottom==frame.height&&rect.right>0&&rect.bottom>0&&((double)rect.right*rect.bottom)<=33554432;
        }
        if(show){
            int moved=!visible||origin.x!=previous_origin.x||origin.y!=previous_origin.y||rect.right!=previous_rect.right||rect.bottom!=previous_rect.bottom;
            if(moved)SetWindowPos(overlay->window,HWND_TOPMOST,origin.x,origin.y,rect.right,rect.bottom,SWP_NOACTIVATE|SWP_SHOWWINDOW);
            if(moved||revision!=painted_revision){InvalidateRect(overlay->window,NULL,FALSE);UpdateWindow(overlay->window);painted_revision=revision;}
            visible=1;previous_rect=rect;previous_origin=origin;
        }else if(visible){ShowWindow(overlay->window,SW_HIDE);visible=0;}
    }
    if(overlay->window)DestroyWindow(overlay->window);
    if(overlay->memory){if(overlay->original_bitmap)SelectObject(overlay->memory,overlay->original_bitmap);if(overlay->bitmap)DeleteObject(overlay->bitmap);DeleteDC(overlay->memory);}
    UnregisterClassW(class_name,instance);
    if(old_dpi)set_dpi(old_dpi);
    if(overlay->alpha)drawing_graphics_stop();
    if(image)catfood_tls_detach(image,tls);
    return 0;
}
mob_overlay* mob_overlay_create(int alpha) {
    mob_overlay* overlay=(mob_overlay*)calloc(1,sizeof(*overlay));if(!overlay)return NULL;
    InitializeSRWLock(&overlay->lock);
    overlay->alpha=alpha;
    overlay->stop=CreateEventW(NULL,TRUE,FALSE,NULL);overlay->ready=CreateEventW(NULL,TRUE,FALSE,NULL);
    if(overlay->stop&&overlay->ready)overlay->thread=CreateThread(NULL,0,overlay_thread,overlay,0,NULL);
    if(!overlay->thread||WaitForSingleObject(overlay->ready,1000)!=WAIT_OBJECT_0||!overlay->window){mob_overlay_destroy(overlay);return NULL;}
    return overlay;
}
void mob_overlay_update(mob_overlay* overlay,const mob_frame* frame) {
    drawing_frame_retain(frame);
    AcquireSRWLockExclusive(&overlay->lock);drawing_frame_release(&overlay->frame);overlay->frame=*frame;overlay->updated=GetTickCount64();overlay->revision++;ReleaseSRWLockExclusive(&overlay->lock);
}
void mob_overlay_destroy(mob_overlay* overlay) {
    if(!overlay)return;
    if(overlay->stop)SetEvent(overlay->stop);
    if(overlay->thread){WaitForSingleObject(overlay->thread,INFINITE);CloseHandle(overlay->thread);}
    if(overlay->ready)CloseHandle(overlay->ready);
    if(overlay->stop)CloseHandle(overlay->stop);
    drawing_frame_release(&overlay->frame);
    free(overlay);
}
