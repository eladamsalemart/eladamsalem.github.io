"""Turn a Maia ONNX model (lc0 export, 6 SE-residual blocks x 64 filters) into the compact
fp16 file js/maia.js reads. Only the policy head is kept (the app's own engine judges positions).
Usage: python3 maia_export.py maia-1100.onnx ../models/maia-1100.bin"""
import sys, numpy as np, onnx
from onnx import numpy_helper as nh

src, dst = sys.argv[1], sys.argv[2]
W = {t.name: nh.to_array(t) for t in onnx.load(src).graph.initializer}
order = ['/inputconv/w/kernel', '/inputconv/w/bias']
for b in range(6):
    p = f'/block{b}/conv'
    order += [p + '1/w/kernel', p + '1/w/bias', p + '2/w/kernel', p + '2/w/bias',
              p + '2/se/matmul1/w', p + '2/se/add1/w', p + '2/se/matmul2/w', p + '2/se/add2/w']
order += ['/policy/conv1/w/kernel', '/policy/conv1/w/bias', '/policy/conv2/w/kernel', '/policy/conv2/w/bias']
assert W['/inputconv/w/kernel'].shape == (64, 112, 3, 3) and W['/block0/conv2/se/matmul1/w'].shape == (64, 8)
assert '/block6/conv1/w/kernel' not in W and W['/policy/conv2/w/kernel'].shape == (80, 64, 3, 3)
blob = np.concatenate([W[k].astype(np.float32).ravel() for k in order]).astype(np.float16)
table = W['/const/mapping_table'].astype(np.int16)  # 1858 moves -> plane*64 + square of the 80x64 output
with open(dst, 'wb') as f:
    f.write(b'MAIA1\0\0\0'); f.write(blob.tobytes()); f.write(table.tobytes())
print(dst, blob.size, 'weights', round((8 + blob.nbytes + table.nbytes) / 1e6, 2), 'MB')
