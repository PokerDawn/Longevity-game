"""Render Tianjianzhui poses from the original Jianxiu sprite."""
from math import cos, radians, sin, sqrt
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]

ASSETS = ROOT / "public/assets/chars"
SIZE = 224
ORIGIN = (41, 68)
SOURCE = Image.open(ASSETS / "jianxiu.png").convert("RGBA")
BODY = SOURCE.copy()
brush = ImageDraw.Draw(BODY)
# Recover the robe edge under the blade and paint in the shoulder under the raised sleeve.
for x in range(58, 140):
    center = round(98 + (x - 58) * .34)
    for y in range(center - 4, center + 5):
        sample = SOURCE.getpixel((x, y + 10)) if x < 98 else (0, 0, 0, 0)
        BODY.putpixel((x, y), sample)
brush.polygon([(52,87),(62,81),(68,86),(67,98),(58,105),(50,100)], fill="#8094a3")
brush.polygon([(52,88),(61,86),(60,97),(52,102)], fill="#b5c3cb")
brush.line([(54,89),(52,97),(49,100)], fill="#4c6172", width=2)
brush.line([(65,88),(63,97),(58,102)], fill="#496473", width=2)

def polygon(draw, points, fill, outline=None):
    draw.polygon([tuple(np.round(p).astype(int)) for p in points], fill, outline)

def segment(draw, start, end, widths, main, light):
    vector = end - start
    across = np.array([-vector[1], vector[0]]) / np.linalg.norm(vector)
    a, b = (across * width for width in widths)
    polygon(draw, [start-a, end-b, end+b, start+a], main, "#455360")
    polygon(draw, [start-a*.73, end-b*.63, end, start+a*.25], light)

def elbow_position(shoulder, wrist, bend):
    upper, lower = 22, 20
    offset = wrist - shoulder
    distance = np.linalg.norm(offset)
    axis = offset / distance
    if distance >= upper + lower:
        return shoulder + offset * (upper / (upper + lower))
    along = float(np.clip((upper**2 - lower**2 + distance**2) / (2 * distance), -upper, upper))
    bend_axis = np.array([0, bend]) - axis * (bend * axis[1])
    bend_axis /= np.linalg.norm(bend_axis)
    return shoulder + axis * along + bend_axis * sqrt(max(0, upper**2 - along**2))

def pose(wrist_xy, angle, bend):
    body = Image.new("RGBA", (SIZE, SIZE))
    body.alpha_composite(BODY, ORIGIN)
    arm = Image.new("RGBA", body.size)
    weapon = Image.new("RGBA", body.size)
    shoulder = np.array([63, 67]) + ORIGIN
    wrist = np.array(wrist_xy) + ORIGIN
    elbow = elbow_position(shoulder, wrist, bend)
    draw = ImageDraw.Draw(arm)
    segment(draw, shoulder, elbow, (9, 9), "#8c9faf", "#dbe2e6")
    segment(draw, elbow, wrist, (9, 4), "#688797", "#b5cbd4")
    segment(draw, wrist*.77+elbow*.23, wrist, (5, 4), "#445c65", "#729292")

    blade = ImageDraw.Draw(weapon)
    forward = np.array([cos(radians(angle)), sin(radians(angle))])
    normal = np.array([-forward[1], forward[0]])
    def local(length, width):
        return wrist + forward*length + normal*width
    polygon(blade, [local(-11,-2),local(13,-2),local(13,2),local(-11,2)], "#586673", "#344250")
    polygon(blade, [local(7,-8),local(11,-7),local(11,7),local(7,8)], "#88a7a9", "#344951")
    polygon(blade, [local(11,-3),local(61,-2),local(76,0),local(11,3)], "#a9c1d0", "#526778")
    blade.line([tuple(local(13,0)), tuple(local(75,0))], fill="#ebf6f7", width=1)
    frame = body
    frame.alpha_composite(arm)
    frame.alpha_composite(weapon)
    draw = ImageDraw.Draw(frame)
    x, y = wrist
    draw.ellipse((x-4,y-4,x+4,y+4), fill="#dbad96", outline="#765c58")
    draw.line((x-2,y-2,x+2,y-2), fill="#f7d7bf")
    return frame

POSES = [
    ((61,94), 21, -1), ((53,84), 0, -1), ((53,63), -43, 1),
    ((58,45), -78, 1), ((66,35), -94, 1), ((68,34), -89, 1),
    ((81,48), -48, 1), ((97,62), -12, 1), ((103,66), -3, 1),
    ((99,68), 3, 1), ((83,82), 15, 1), ((65,92), 23, -1),
]
sheet = Image.new("RGBA", (SIZE*4,SIZE*3))
for index, (wrist,angle,bend) in enumerate(POSES):
    sheet.alpha_composite(pose(wrist,angle,bend), ((index%4)*SIZE,(index//4)*SIZE))
sheet.save(ASSETS / "jianxiu_tianjianzhui.png")
