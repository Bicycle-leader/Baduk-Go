// The archived Leela Zero network uses NHWC convolutions and two dense heads.
// Fold inference-mode batch normalization into each convolution once on load.
export function createLeelaNetwork(tf, bytes, manifest) {
  const weights = new Map(manifest.map(({weight_name, offset, length, shape}) => [
    weight_name, tf.tensor(new Float32Array(bytes, offset, length), shape),
  ]));
  const tensor = (layer, key) => weights.get(layer + '_' + key + ':0');
  const filter = (layer, bn) => tf.tidy(() => {
    const scale = tf.rsqrt(tensor(bn, 'running_var').add(1e-5));
    return {
      kernel: tensor(layer, 'W').mul(scale),
      bias: tensor(layer, 'b').sub(tensor(bn, 'running_mean')).mul(scale),
    };
  });
  const tower = [];
  for (let i = 0; weights.has('conv2d' + i + '_W:0'); i++) {
    tower.push(filter('conv2d' + i, 'bn' + i));
  }
  const policy = filter('pol!conv2d', 'pol!bn');
  const value = filter('val!conv2d', 'val!bn');
  for (const [name, weight] of weights) {
    if (!name.includes('!fc')) {
      weight.dispose();
      weights.delete(name);
    }
  }
  function convolution(x, {kernel, bias}, activation = 'relu') {
    return tf.fused.conv2d({x, filter: kernel, bias, strides: 1, pad: 'same', activation});
  }
  function dense(x, layer) {
    return tf.matMul(x, tensor(layer, 'W')).add(tensor(layer, 'b'));
  }
  return (input, output) => tf.tidy(() => {
    let x = convolution(tf.tensor4d(input, [1, 19, 19, 18]), tower[0]);
    for (let i = 1; i < tower.length; i += 2) {
      const residual = convolution(convolution(x, tower[i]), tower[i + 1], 'linear');
      x = tf.relu(residual.add(x));
    }
    // Native Leela applies softmax after reversing the sampled board symmetry.
    const logits = dense(convolution(x, policy).reshape([1, 722]), 'pol!fc');
    const hidden = tf.relu(dense(convolution(x, value).reshape([1, 361]), 'val!fc1'));
    output.set(logits.dataSync());
    output[362] = tf.tanh(dense(hidden, 'val!fc2')).dataSync()[0];
  });
}
