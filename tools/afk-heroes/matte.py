"""The figure cut out of its picture: python matte.py in.png out_mask.png ... (pairs), by ComfyUI's local BiRefNet (127.0.0.1:8188)."""
import sys, os, json, time, shutil, urllib.request
URL = 'http://127.0.0.1:8188'; ROOT = os.path.join(os.path.expanduser('~'), 'Tools', 'ComfyUI_windows_portable', 'ComfyUI')
for src, dst in zip(sys.argv[1::2], sys.argv[2::2]):
    n = 'matte_' + os.path.basename(src); shutil.copy(src, os.path.join(ROOT, 'input', n))
    g = {'1': {'class_type': 'LoadImage', 'inputs': {'image': n}}, '2': {'class_type': 'LoadBackgroundRemovalModel', 'inputs': {'bg_removal_name': 'birefnet.safetensors'}},
         '3': {'class_type': 'RemoveBackground', 'inputs': {'bg_removal_model': ['2', 0], 'image': ['1', 0]}}, '4': {'class_type': 'MaskToImage', 'inputs': {'mask': ['3', 0]}},
         '5': {'class_type': 'SaveImage', 'inputs': {'images': ['4', 0], 'filename_prefix': 'gen/matte'}}}
    r = urllib.request.Request(URL + '/prompt', data=json.dumps({'prompt': g}).encode(), headers={'Content-Type': 'application/json'}); pid = json.loads(urllib.request.urlopen(r).read())['prompt_id']
    while True:
        h = json.loads(urllib.request.urlopen(URL + '/history/' + pid).read())
        if pid in h and h[pid].get('status', {}).get('completed') is not None: break
        time.sleep(0.3)
    im = h[pid]['outputs']['5']['images'][0]; shutil.copy(os.path.join(ROOT, 'output', im['subfolder'], im['filename']), dst); print(dst)
