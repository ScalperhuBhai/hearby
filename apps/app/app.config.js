// The web app is served at <HEARBY_BASE_PATH>/app/ — "" for a judge's local run or Docker, "/hearby" on vixitai.com.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: `${process.env.HEARBY_BASE_PATH || ''}/app` },
});
