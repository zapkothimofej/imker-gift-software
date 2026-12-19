#!/bin/sh
set -eu
cd "$(dirname "$0")"
ffmpeg -v error -y -i picture.mp4 -i gold.wav -map 0:v -map 1:a -c:v copy -af 'volume=2.8dB,alimiter=limit=0.87:level=0:latency=1' -c:a aac -b:a 256k -movflags +faststart -metadata title="Imker Logbuch · Goldlicht" Imker-Logbuch.mp4
ffmpeg -v error -xerror -i Imker-Logbuch.mp4 -f null -
ffprobe -v error -show_entries stream=codec_name,duration,width,height,r_frame_rate,nb_frames,pix_fmt -of compact Imker-Logbuch.mp4
ffmpeg -v error -y -ss 16.9 -i Imker-Logbuch.mp4 -frames:v 1 cover.jpg
