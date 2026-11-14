# Performance Benchmark & Metric Results
**Target:** CricPitch Express Server & Vite 8 SPA  
**Environment:** Node.js v22.19.0, Windows 11 x64  
**Date:** November 2026  

---

## 1. Micro-Benchmark Execution Results

### Local Health Endpoint Throughput (100 Requests Sequential)
```
Processed 100 health requests in 238.85ms (~419 req/s, avg 2.39ms/req)
Internal Middleware Processing Time: 0.36ms - 0.70ms per hit
HTTP Status: 200 OK (100% success)
```

---

## 2. Frontend Bundle Size & Compilation Metrics

```
vite v8.3.5 building client environment for production...
transforming...
✓ 2424 modules transformed.
rendering chunks...
computing gzip size...

Asset                                      Size       Gzip Size
dist/index.html                            4.77 kB    1.52 kB
dist/assets/index-1L6UVipU.css            70.34 kB   11.82 kB
dist/assets/rolldown-runtime-XKyaHtl9.js   0.72 kB    0.42 kB
dist/assets/animation-vendor-HPtay4w-.js 145.40 kB   48.19 kB
dist/assets/index-C7CRDiAd.js            197.57 kB   54.01 kB
dist/assets/react-vendor-DMDsmQPc.js     210.54 kB   65.70 kB

✓ Built in 1.23s
```

---

## 3. Linter Execution Performance

```
> frontend@0.0.0 lint
> oxlint

Found 0 warnings and 0 errors.
Finished in 62ms on 30 files with 104 rules using 16 threads.
```
