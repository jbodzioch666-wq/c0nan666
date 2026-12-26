# comfy.sh log command ... : ComfyUI of our own for one command, stopped by its process id after it - or at once when free commit falls under 3 GB. The least free commit and memory seen are printed.
LOG=$1; shift; netstat -ano | grep -q ":8188 .*LISTEN" && { echo "port 8188 is in use: not ours"; exit 1; }
cd ~/Tools/ComfyUI_windows_portable && (exec ./python_embeded/python.exe -s ComfyUI/main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --disable-auto-launch > "$LOG" 2>&1) & PID=$!
cd "$OLDPWD" 2>/dev/null; end() { kill $PID 2>/dev/null; wait $PID 2>/dev/null; kill $W 2>/dev/null; netstat -ano | grep -q ":8188 .*LISTEN" && echo "8188 STILL OPEN" || echo "ComfyUI stopped"; cat "$LOG.least"; }; trap end EXIT; trap 'exit 1' INT TERM
(LC=99; LR=99; while kill -0 $PID 2>/dev/null; do set -- $(powershell -NoProfile -c "\$o=Get-CimInstance Win32_OperatingSystem; '{0} {1}' -f [math]::Floor(\$o.FreeVirtualMemory/1MB*10),[math]::Floor(\$o.FreePhysicalMemory/1MB*10)" | tr -d '\r')
  [ $1 -lt $((LC*10)) ] && LC=$(($1/10)); [ $2 -lt $((LR*10)) ] && LR=$(($2/10)); echo "least free: commit $LC GB, memory $LR GB" > "$LOG.least"; [ $1 -lt 30 ] && { echo "commit under 3 GB: stopped" >> "$LOG.least"; kill $PID; break; }; sleep 3; done) & W=$!
for i in $(seq 120); do curl -s -m 2 http://127.0.0.1:8188/system_stats > /dev/null && break; sleep 1; done
"$@"
