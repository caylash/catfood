#pragma once
#include <windows.h>
#ifdef __cplusplus
extern "C" {
#endif
#define MOB_OVERLAY_LIMIT 128
#define DRAW_OVERLAY_LIMIT 128
typedef struct draw_image draw_image;
typedef struct draw_command { int kind,x,y,x2,y2,width,filled,length;COLORREF color;wchar_t text[256];int align;int alpha,size,radius,points_count;POINT points[32];double value,start,sweep;COLORREF background;draw_image* image;int font,shadow; } draw_command;
typedef struct mob_box { double left,top,right,bottom,distance; } mob_box;
typedef struct mob_frame { int width,height,count;mob_box boxes[MOB_OVERLAY_LIMIT];int drawing_count;draw_command drawing[DRAW_OVERLAY_LIMIT]; } mob_frame;
typedef struct mob_overlay mob_overlay;
mob_overlay* mob_overlay_create(int alpha);
void mob_overlay_update(mob_overlay*,const mob_frame*);
void mob_overlay_destroy(mob_overlay*);
void mob_overlay_draw(HDC,const mob_frame*);
int mob_overlay_game_focused(void);
int drawing_graphics_start(void);
void drawing_graphics_stop(void);
void drawing_render(void*,int,int,const mob_frame*);
draw_image* drawing_image_load(const void*,size_t,volatile LONG*,const char**);
void drawing_image_retain(draw_image*);
void drawing_image_release(draw_image*);
void drawing_image_size(draw_image*,int*,int*);
void drawing_frame_retain(const mob_frame*);
void drawing_frame_release(const mob_frame*);
int drawing_measure(const wchar_t*,int,int,int*,int*);
#ifdef __cplusplus
}
#endif
