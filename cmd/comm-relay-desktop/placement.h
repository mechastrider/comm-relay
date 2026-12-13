typedef struct {
    int x, y, width, height, maximized;
} DesktopFrame;

int restoreDesktopFrame(DesktopFrame frame, const char *title);
int captureDesktopFrame(DesktopFrame *frame);
