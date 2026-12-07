typedef struct {
    int x, y, width, height, maximized;
} DesktopFrame;

int restoreDesktopFrame(DesktopFrame frame);
int captureDesktopFrame(DesktopFrame *frame);
