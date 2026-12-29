# -*- coding: utf-8 -*-
"""
生成应用图标与启动图（全部程序化绘制，无版权素材）。
输出：
  www/icons/favicon.png, icon-180.png, icon-192.png, icon-512.png, icon-1024.png
  ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
  ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png

依赖：Pillow（pip install pillow）
用法：python tools/make_icons.py   （在工程根目录执行）
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_ICONS = os.path.join(ROOT, "www", "icons")
IOS_ASSETS = os.path.join(ROOT, "ios", "App", "App", "Assets.xcassets")
APPICON_DIR = os.path.join(IOS_ASSETS, "AppIcon.appiconset")
SPLASH_DIR = os.path.join(IOS_ASSETS, "Splash.imageset")

BG_TOP = (146, 214, 96)
BG_BOT = (46, 120, 62)
SPLASH_BG_TOP = (34, 72, 44)
SPLASH_BG_BOT = (18, 42, 26)


def vertical_gradient(size, top, bot):
    w, h = size
    grad = Image.new("RGBA", size)
    gp = grad.load()
    for y in range(h):
        t = y / max(1, h - 1)
        tt = t * t * (3 - 2 * t)
        c = tuple(int(top[i] * (1 - tt) + bot[i] * tt) for i in range(3))
        for x in range(w):
            gp[x, y] = c + (255,)
    return grad


def draw_icon(size, rounded=True):
    """绘制 1024 比例的图标；rounded=True 时带圆角透明背景（用于 PWA/favicon），
    False 时输出满幅方形（iOS AppIcon 不允许透明通道）。"""
    S = size * 4  # 超采样
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    grad = vertical_gradient((S, S), BG_TOP, BG_BOT)

    if rounded:
        mask = Image.new("L", (S, S), 0)
        md = ImageDraw.Draw(mask)
        rad = int(S * 0.235)
        md.rounded_rectangle([0, 0, S - 1, S - 1], radius=rad, fill=255)
        img.paste(grad, (0, 0), mask)
    else:
        img.paste(grad, (0, 0))
        mask = Image.new("L", (S, S), 255)

    # 左上柔光
    light = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(light)
    ld.ellipse([-S * 0.25, -S * 0.32, S * 0.75, S * 0.55], fill=(255, 255, 220, 60))
    light = light.filter(ImageFilter.GaussianBlur(S * 0.08))
    img = Image.alpha_composite(
        img, Image.composite(light, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask)
    )
    d = ImageDraw.Draw(img)

    cx, cy = S * 0.5, S * 0.46
    d.ellipse([S * 0.18, S * 0.74, S * 0.82, S * 0.90], fill=(30, 92, 48, 160))

    # 花瓣
    n = 14
    R = S * 0.275
    for i in range(n):
        a = 2 * math.pi * i / n + 0.18
        px = cx + math.cos(a) * R
        py = cy + math.sin(a) * R
        rw = S * 0.085
        rh = S * 0.135
        petal = Image.new("RGBA", (int(rw * 2 + 8), int(rh * 2 + 8)), (0, 0, 0, 0))
        pd = ImageDraw.Draw(petal)
        pcx, pcy = petal.size[0] / 2, petal.size[1] / 2
        pd.ellipse([pcx - rw, pcy - rh, pcx + rw, pcy + rh], fill=(255, 197, 46, 255))
        pd.ellipse(
            [pcx - rw * 0.72, pcy - rh * 0.78, pcx + rw * 0.3, pcy + rh * 0.2],
            fill=(255, 226, 96, 255),
        )
        petal = petal.rotate(-math.degrees(a) - 90, resample=Image.BICUBIC, expand=True)
        img.alpha_composite(petal, (int(px - petal.size[0] / 2), int(py - petal.size[1] / 2)))
    d = ImageDraw.Draw(img)

    # 花盘和表情
    cr = S * 0.165
    d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=(139, 84, 34, 255))
    d.ellipse([cx - cr * 0.86, cy - cr * 0.9, cx + cr * 0.78, cy + cr * 0.72], fill=(166, 104, 44, 255))
    d.ellipse([cx - cr * 0.82, cy + cr * 0.05, cx - cr * 0.42, cy + cr * 0.38], fill=(224, 132, 86, 140))
    d.ellipse([cx + cr * 0.42, cy + cr * 0.05, cx + cr * 0.82, cy + cr * 0.38], fill=(224, 132, 86, 140))
    er = S * 0.030
    for sx in (-1, 1):
        ex = cx + sx * cr * 0.38
        ey = cy - cr * 0.12
        d.ellipse([ex - er, ey - er * 1.3, ex + er, ey + er * 1.3], fill=(42, 24, 12, 255))
        d.ellipse([ex - er * 0.35, ey - er * 0.8, ex + er * 0.12, ey - er * 0.3], fill=(255, 255, 255, 235))
    d.arc(
        [cx - cr * 0.42, cy - cr * 0.08, cx + cr * 0.42, cy + cr * 0.56],
        start=20,
        end=160,
        fill=(42, 24, 12, 255),
        width=max(2, int(S * 0.016)),
    )

    # 左下角小叶子
    leaf = Image.new("RGBA", (int(S * 0.34), int(S * 0.22)), (0, 0, 0, 0))
    ld2 = ImageDraw.Draw(leaf)
    ld2.ellipse([0, 0, S * 0.34, S * 0.22], fill=(66, 156, 72, 255))
    ld2.line([S * 0.03, S * 0.12, S * 0.3, S * 0.09], fill=(126, 206, 110, 255), width=max(2, int(S * 0.012)))
    leaf = leaf.rotate(18, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(leaf, (int(S * 0.13), int(S * 0.69)))

    return img.resize((size, size), Image.LANCZOS)


def make_splash(icon):
    """2732x2732 启动图：深绿渐变底 + 居中图标 + 标题（LaunchScreen 为 aspectFill）。"""
    S = 2732
    img = vertical_gradient((S, S), SPLASH_BG_TOP, SPLASH_BG_BOT)
    ic = icon.resize((520, 520), Image.LANCZOS)
    img.alpha_composite(ic, ((S - 520) // 2, (S - 520) // 2 - 40))
    d = ImageDraw.Draw(img)
    # 底部一条柔和的草地点缀，横屏 aspectFill 时大致落在屏幕下缘
    d.ellipse([-S * 0.1, S * 0.92, S * 1.1, S * 1.35], fill=(24, 60, 34, 255))
    d.ellipse([-S * 0.1, S * 0.96, S * 1.1, S * 1.4], fill=(20, 50, 30, 255))
    return img.convert("RGB")


def main():
    os.makedirs(WEB_ICONS, exist_ok=True)
    os.makedirs(APPICON_DIR, exist_ok=True)
    os.makedirs(SPLASH_DIR, exist_ok=True)

    for sz, name in [(64, "favicon.png"), (180, "icon-180.png"), (192, "icon-192.png"), (512, "icon-512.png"), (1024, "icon-1024.png")]:
        draw_icon(sz).save(os.path.join(WEB_ICONS, name))
        print("saved www/icons/" + name)

    # iOS AppIcon：满幅方形、无 alpha（App Store / 系统要求）
    app_icon = draw_icon(1024, rounded=False).convert("RGB")
    app_icon.save(os.path.join(APPICON_DIR, "AppIcon-512@2x.png"))
    print("saved AppIcon-512@2x.png")

    splash = make_splash(draw_icon(1024))
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        splash.save(os.path.join(SPLASH_DIR, name))
        print("saved " + name)


if __name__ == "__main__":
    main()
