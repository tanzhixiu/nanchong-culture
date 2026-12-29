"""生成站点宣传短片与背景音乐（本地 ffmpeg，无外部依赖服务）"""
import os
import subprocess
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = r"C:\Users\谭之秀\Doubao\chats\2026-12-08\new-chat-1"
IMG = os.path.join(ROOT, "images")

CLIPS = [
    "memorial.jpg",         # 朱德同志故居纪念馆航拍
    "zhude-residence.jpg",  # 朱德故居
    "linlang-star.jpg",     # 五角星形的琳琅山
    "ding-mansion-2.jpg",   # 丁氏庄园（客家）
    "langzhong-panorama.jpg",  # 阆中古城
    "puppet-2.jpg",         # 川北大木偶
    "papercut-vase.jpg",    # 仪陇剪纸
]

FPS = 25
DUR = 4.0            # 单镜时长
XF = 0.8             # 转场时长
FRAMES = int(DUR * FPS)

inputs = []
for c in CLIPS:
    inputs += ["-i", os.path.join(IMG, c)]

parts = []
for i, _ in enumerate(CLIPS):
    if i % 2 == 0:
        z = "min(1.0+0.0009*on,1.14)"
    else:
        z = "max(1.14-0.0009*on,1.0)"
    parts.append(
        f"[{i}:v]scale=1920:1080:force_original_aspect_ratio=increase,"
        f"crop=1920:1080,zoompan=z='{z}':d={FRAMES}:"
        f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720:fps={FPS},"
        f"format=yuv420p,setsar=1[v{i}]"
    )

# 逐段交叉淡化，offset 依次递进
last = "v0"
for i in range(1, len(CLIPS)):
    offset = i * (DUR - XF)
    out = f"x{i}" if i < len(CLIPS) - 1 else "vout"
    parts.append(
        f"[{last}][v{i}]xfade=transition=fade:duration={XF}:offset={offset:.2f}[{out}]"
    )
    last = out

total = len(CLIPS) * DUR - (len(CLIPS) - 1) * XF
bgm = os.path.join(ROOT, "audio", "bgm_raw.wav")
parts.append(
    f"[{len(CLIPS)}:a]atrim=0:{total:.2f},asetpts=N/SR/TB,"
    f"afade=t=in:st=0:d=2,afade=t=out:st={total-3:.2f}:d=3,"
    f"volume=0.9,aresample=44100[aout]"
)

cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"] + inputs
cmd += ["-i", bgm]
cmd += ["-filter_complex", ";".join(parts)]
cmd += ["-map", "[vout]", "-map", "[aout]"]
cmd += ["-t", f"{total:.2f}", "-c:v", "libx264", "-preset", "medium", "-crf", "26",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "96k", "-ac", "2",
        os.path.join(ROOT, "video", "nanchong-promo.mp4")]

print("总时长：%.1f 秒" % total)
subprocess.run(cmd, check=True)

# 背景音乐转 mp3（整首循环播放用）
subprocess.run([
    FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
    "-i", bgm, "-c:a", "libmp3lame", "-b:a", "128k", "-ac", "2",
    os.path.join(ROOT, "audio", "nanchong-bgm.mp3"),
], check=True)

for f in (os.path.join(ROOT, "video", "nanchong-promo.mp4"),
          os.path.join(ROOT, "audio", "nanchong-bgm.mp3")):
    print(os.path.basename(f), round(os.path.getsize(f) / 1024 / 1024, 2), "MB")
