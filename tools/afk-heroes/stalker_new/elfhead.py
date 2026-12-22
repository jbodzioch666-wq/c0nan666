"""The Wood Elf's head painted from the user's sheet: hdet/headpaint.py with one thing changed - where a view has landmarks, its scale and place come from them alone
(the sheet's collar and straps, and the braids' own way of hanging, are not in the model's outline and threw the fit off by a third). python elfhead.py config.json"""
import sys, os
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hdet', 'headpaint.py'); s = open(H).read(); a = "    rows = np.where(mk.any(1))[0]; k0 ="; assert s.count(a) == 1
s = s.replace(a, """    if P.get('marks', {}).get(k_):
        M_ = turn(V[MI[k_]], v['a'])[:, [0, 2]]; U_ = np.array([[u / q, w / q] for _, (u, w) in P['marks'][k_]]); A_ = M_ - M_.mean(0); B_ = (U_ - U_.mean(0)) * [1, -1]; s_ = (A_ * B_).sum() / (A_ * A_).sum(); t_ = U_.mean(0) - M_.mean(0) * [s_, -s_]; b_ = (s_, t_[0], t_[1], float(v['a'])); return b_, iou(b_), im, mk, q
""" + a)
s += "\nimport pickle; pickle.dump({k: {q: REG[k][q] for q in ('k', 'tx', 'ty', 'a', 'dx', 'dy', 'q')} | {'pic': views[k]['pic']} for k in REG}, open(base + '_views.pkl', 'wb'))\n"   # (how each picture lies on the head: headparts.py paints the eyes from the front one itself)
exec(compile(s, H, 'exec'), {'__file__': H, '__name__': '__main__'})
