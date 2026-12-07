import sys, json, numpy as np, soundfile as sf
proj = sys.argv[1]; OFF = float(sys.argv[2]); DUR = float(sys.argv[3]); FPS = 30
def env(path):
    x, sr = sf.read(path); x = x.mean(1) if x.ndim > 1 else x
    n = int(DUR*FPS); out = []
    for f in range(n):
        a = int((OFF + f/FPS)*sr); b = int((OFF + (f+1)/FPS)*sr)
        seg = x[a:b]; out.append(float(np.sqrt((seg**2).mean())) if len(seg) else 0.0)
    out = np.array(out); return out
v = env(f'{proj}/work/stems/vocals.wav'); i = env(f'{proj}/work/stems/instrumental.wav')
vn = np.clip(v / (np.percentile(v, 95) + 1e-9), 0, 1.2); inn = i / (np.percentile(i, 95) + 1e-9)
beat = 60/129.82
for bar in range(11):
    a = int(bar*4*beat*FPS); b = int((bar+1)*4*beat*FPS)
    print(f'bar {bar:2d} t={bar*4*beat:5.2f}s  inst={inn[a:b].mean():.2f}  vocal={vn[a:b].mean():.2f}')
open(f'{proj}/web/assets/audio_env.js','w').write('window.AUDIO_ENV=' + json.dumps({'fps':FPS,'vocal':[round(float(q),3) for q in vn]}) + ';\n')
