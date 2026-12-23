# puts work/table.txt into depthcrawl.html as MOBK_HANDS (the rest of the file is left byte for byte)
import os, re
D = os.path.dirname(os.path.abspath(__file__)); W = os.environ.get('HANDS_WORK') or os.path.join(D, 'work'); F = os.path.join(D, '..', '..', '..', 'depthcrawl.html')
s = open(F, encoding='ascii', newline='').read(); t = open(os.path.join(W, 'table.txt')).read(); s, n = re.subn(r"const MOBK_HANDS = '[^']*';", lambda m: "const MOBK_HANDS = '" + t + "';", s); assert n == 1, n
open(F, 'w', encoding='ascii', newline='').write(s); print('table', len(t))
