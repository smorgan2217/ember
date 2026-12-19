import cairocffi as cairo, math, sys
def icon(size, out, pad_frac=0.0, bg=True):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(s)
    S = size
    # dark background with a warm glow from the lower right
    c.set_source_rgb(0.043, 0.043, 0.047); c.paint()
    g = cairo.RadialGradient(S*0.72, S*0.78, 0, S*0.72, S*0.78, S*0.75)
    g.add_color_stop_rgba(0, 1.0, 0.36, 0.16, 0.55); g.add_color_stop_rgba(1, 1.0, 0.36, 0.16, 0.0)
    c.set_source(g); c.paint()
    # the orange tile
    inset = S*(0.17 + pad_frac); w = S - 2*inset; r = w*0.24
    x, y = inset, inset
    c.new_sub_path()
    c.arc(x+w-r, y+r, r, -math.pi/2, 0); c.arc(x+w-r, y+w-r, r, 0, math.pi/2)
    c.arc(x+r, y+w-r, r, math.pi/2, math.pi); c.arc(x+r, y+r, r, math.pi, 3*math.pi/2); c.close_path()
    lg = cairo.LinearGradient(x, y, x+w, y+w)
    lg.add_color_stop_rgb(0, 1.0, 0.54, 0.30); lg.add_color_stop_rgb(1, 0.91, 0.25, 0.16)
    c.set_source(lg); c.fill()
    # a bold geometric E in near-black
    c.set_source_rgb(0.10, 0.043, 0.024)
    ex, ey, ew, eh = x+w*0.30, y+w*0.24, w*0.42, w*0.52
    t = eh*0.17
    def rr(a,b,cw,ch,rad):
        c.new_sub_path(); c.arc(a+cw-rad,b+rad,rad,-math.pi/2,0); c.arc(a+cw-rad,b+ch-rad,rad,0,math.pi/2); c.arc(a+rad,b+ch-rad,rad,math.pi/2,math.pi); c.arc(a+rad,b+rad,rad,math.pi,3*math.pi/2); c.close_path(); c.fill()
    rr(ex, ey, t, eh, t*0.3)
    rr(ex, ey, ew, t, t*0.3)
    rr(ex, ey+eh/2-t/2, ew*0.82, t, t*0.3)
    rr(ex, ey+eh-t, ew, t, t*0.3)
    s.write_to_png(out)
icon(512, "icon-512.png"); icon(192, "icon-192.png"); icon(180, "apple-icon.png"); icon(512, "icon-maskable-512.png", pad_frac=0.07); icon(64, "icon-64.png")
