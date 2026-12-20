#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
case "${1:-demo}" in
  demo) take=demo; name=Shoulder ;;
  nami) take=nami; name=Nami ;;
  mika) take=mika; name=Mika ;;
  *) echo "Usage: sh art/record.sh [demo|nami|mika]" >&2; exit 2 ;;
esac
if [ "$take" = demo ]; then
  node art/capture-demo.cjs
else
  node art/capture-character.cjs "$take"
fi
node art/render-audio.cjs "capture-work/$take/audio.json" "capture-work/$take.wav"
ffmpeg -loglevel error -y -framerate 30 -i "capture-work/$take/%03d.jpg" -i "capture-work/$take.wav" -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p' -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:v libx264 -preset medium -crf 17 -g 60 -af 'volume=4dB,alimiter=limit=0.86:attack=3:release=70:level=0:latency=1' -c:a aac -b:a 160k -movflags +faststart "capture-work/AIMPOP-$name.mp4"
ffprobe -v error -show_entries stream=codec_type,codec_name,duration,width,height,nb_frames -of csv "capture-work/AIMPOP-$name.mp4"
