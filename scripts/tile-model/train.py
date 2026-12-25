"""Small CNN tile classifier (JAX, CPU). Exports weights for a hand-written JS forward pass."""
import glob, json, sys, time
import jax, jax.numpy as jnp, numpy as np, optax

from synth import CLASSES, H, W

LAYERS = [("conv", 3, 16), ("pool",), ("conv", 16, 32), ("pool",), ("conv", 32, 48), ("conv", 48, 48), ("pool",),
          ("conv", 48, 96), ("pool",), ("flat",), ("dense", (H // 16) * (W // 16) * 96, 128), ("dense", 128, len(CLASSES))]
MEAN, STD = 0.5, 0.25


def init(key):
    params = []
    for layer in LAYERS:
        if layer[0] == "conv":
            key, k = jax.random.split(key)
            fan = 9 * layer[1]
            params.append({"w": jax.random.normal(k, (3, 3, layer[1], layer[2])) * np.sqrt(2 / fan), "b": jnp.zeros(layer[2])})
        elif layer[0] == "dense":
            key, k = jax.random.split(key)
            params.append({"w": jax.random.normal(k, (layer[1], layer[2])) * np.sqrt(2 / layer[1]), "b": jnp.zeros(layer[2])})
    return params


def forward(params, x, key=None):
    x = (x.astype(jnp.float32) / 255 - MEAN) / STD
    i = 0
    n_dense = sum(1 for l in LAYERS if l[0] == "dense")
    d = 0
    for layer in LAYERS:
        if layer[0] == "conv":
            p = params[i]; i += 1
            x = jax.lax.conv_general_dilated(x, p["w"], (1, 1), "SAME", dimension_numbers=("NHWC", "HWIO", "NHWC")) + p["b"]
            x = jax.nn.relu(x)
        elif layer[0] == "pool":
            x = jax.lax.reduce_window(x, -jnp.inf, jax.lax.max, (1, 2, 2, 1), (1, 2, 2, 1), "VALID")
        elif layer[0] == "flat":
            x = x.reshape(x.shape[0], -1)
        else:
            p = params[i]; i += 1; d += 1
            if key is not None and d == n_dense:  # dropout before the classifier
                key, k = jax.random.split(key)
                x = x * jax.random.bernoulli(k, 0.7, x.shape) / 0.7
            x = x @ p["w"] + p["b"]
            if d < n_dense:
                x = jax.nn.relu(x)
    return x


def load(pattern):
    xs, ys = [], []
    for f in sorted(glob.glob(pattern)):
        z = np.load(f); xs.append(z["x"]); ys.append(z["y"])
    return np.concatenate(xs), np.concatenate(ys).astype(np.int32)


def main(epochs=10, batch=128):
    xtr, ytr = load("train*.npz")
    xva, yva = load("val.npz")
    print("train", xtr.shape, "val", xva.shape, flush=True)
    key = jax.random.PRNGKey(0)
    params = init(key)
    steps = epochs * (len(xtr) // batch)
    opt = optax.adamw(optax.warmup_cosine_decay_schedule(0, 2e-3, 300, steps), weight_decay=1e-4)
    state = opt.init(params)

    @jax.jit
    def step(params, state, x, y, key):
        def loss_fn(p):
            logits = forward(p, x, key)
            return optax.softmax_cross_entropy_with_integer_labels(logits, y).mean()
        loss, g = jax.value_and_grad(loss_fn)(params)
        upd, state = opt.update(g, state, params)
        return optax.apply_updates(params, upd), state, loss

    predict = jax.jit(lambda p, x: jnp.argmax(forward(p, x), -1))
    rng = np.random.default_rng(0)
    for ep in range(epochs):
        t = time.time(); perm = rng.permutation(len(xtr)); losses = []
        for b in range(len(xtr) // batch):
            idx = perm[b * batch:(b + 1) * batch]
            xb = xtr[idx]
            if rng.random() < 0.5:  # random small shift (crop jitter on top of the generator's)
                dx, dy = rng.integers(-3, 4), rng.integers(-3, 4)
                xb = np.roll(xb, (dy, dx), (1, 2))
            key, k = jax.random.split(key)
            params, state, loss = step(params, state, xb, ytr[idx], k)
            losses.append(float(loss))
            if b % 100 == 0:
                print(f"  epoch {ep + 1} step {b} loss {np.mean(losses[-100:]):.3f} {time.time() - t:.0f}s", flush=True)
        pred = np.concatenate([np.asarray(predict(params, xva[i:i + 512])) for i in range(0, len(xva), 512)])
        print(f"epoch {ep + 1} loss {np.mean(losses):.3f} val acc {(pred == yva).mean():.4f} ({time.time() - t:.0f}s)", flush=True)
        export(params, sys.argv[1] if len(sys.argv) > 1 else "tile-model")
    wrong = {}
    for p, y in zip(pred, yva):
        if p != y:
            wrong[f"{CLASSES[y]}->{CLASSES[p]}"] = wrong.get(f"{CLASSES[y]}->{CLASSES[p]}", 0) + 1
    print("top confusions", sorted(wrong.items(), key=lambda kv: -kv[1])[:12])
    export(params, sys.argv[1] if len(sys.argv) > 1 else "tile-model")


def export(params, out):
    """Float16 weights in one binary + a JSON manifest (layer list, shapes, offsets)."""
    blobs, manifest, offset, i = [], [], 0, 0
    for layer in LAYERS:
        entry = {"type": layer[0]}
        if layer[0] in ("conv", "dense"):
            p = params[i]; i += 1
            for name in ("w", "b"):
                a = np.asarray(p[name], np.float16)
                entry[name] = {"shape": list(a.shape), "offset": offset}
                blobs.append(a.tobytes()); offset += a.nbytes
        manifest.append(entry)
    open(out + ".bin", "wb").write(b"".join(blobs))
    json.dump({"input": [H, W], "mean": MEAN, "std": STD, "classes": CLASSES, "layers": manifest}, open(out + ".json", "w"))
    print("exported", out, offset, "bytes")


if __name__ == "__main__":
    main()
