"""A bright steel face tinted blue for TRELLIS only: python tint.py in.png out.png (cut-out in_m.png). Grey steel before a grey backdrop is taken for a hole: the Guardian's shield came back as an empty frame."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
A = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float); M = nd.binary_fill_holes(np.asarray(Image.open(sys.argv[1][:-4] + '_m.png').convert('L')) > 127)
g = nd.binary_closing(nd.gaussian_filter(((A[..., 0] - A[..., 2]) > 28).astype(float), 1.2) > 0.35, iterations=4); s = nd.gaussian_filter((~g & nd.binary_erosion(M, iterations=8)).astype(float), 1)[..., None]
B = A * (1 - s) + (A.mean(2) / 170)[..., None] * np.array([38, 52, 110]) * s; B[~nd.binary_dilation(M, iterations=2)] = 235; Image.fromarray(B.clip(0, 255).astype(np.uint8)).save(sys.argv[2])
