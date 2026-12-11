// Reprend app.json. Sur GitHub Pages, le site vit dans le sous-dossier « /Triply » :
// la mise en ligne automatique passe EXPO_BASE_URL=/Triply. En local, rien ne change.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
