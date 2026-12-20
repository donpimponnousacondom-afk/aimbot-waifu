#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node art/capture-demo.cjs
node art/render-audio.cjs capture-work/demo/audio.json capture-work/demo.wav
ffmpeg -loglevel error -y -framerate 30 -i capture-work/demo/%03d.jpg -i capture-work/demo.wav -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p' -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:v libx264 -preset medium -crf 17 -g 60 -af 'volume=4dB,alimiter=limit=0.86:attack=3:release=70:level=0:latency=1' -c:a aac -b:a 160k -movflags +faststart capture-work/AIMPOP-Shoulder.mp4
ffprobe -v error -show_entries stream=codec_type,codec_name,duration,width,height,nb_frames -of csv capture-work/AIMPOP-Shoulder.mp4
