# heavy.sh "who" [comfy] -- command ...: a heavy step under the shared lock ($LOCK), with ComfyUI running if asked; both given back whatever happens
L=${LOCK:-C:/Users/c0nan/AppData/Local/Temp/claude/s/775513368460/scratchpad/heavy.lock}; who=$1; shift; CO=; [ "$1" = comfy ] && { CO=1; shift; }; [ "$1" = -- ] && shift
until mkdir "$L" 2>/dev/null; do sleep 5; done; echo "$who" > "$L/owner"; echo "lock at $(date +%T)"; PID=
end(){ [ -n "$PID" ] && kill $PID 2>/dev/null; [ -n "$PID" ] && wait $PID 2>/dev/null; rm -f "$L/owner"; rmdir "$L"; echo "lock back at $(date +%T)"; }; trap end EXIT; trap 'exit 1' INT TERM
if [ -n "$CO" ]; then
  curl -s -m 2 http://127.0.0.1:8188/system_stats >/dev/null && { echo "ComfyUI already up: not mine, stopping"; exit 1; }
  (cd ~/Tools/ComfyUI_windows_portable && exec ./python_embeded/python.exe -s ComfyUI/main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --disable-auto-launch > ${COMFYLOG:-/tmp/comfy_vg.log} 2>&1) & PID=$!
  for i in $(seq 90); do curl -s -m 2 http://127.0.0.1:8188/system_stats >/dev/null && break; sleep 1; done
fi
"$@"
