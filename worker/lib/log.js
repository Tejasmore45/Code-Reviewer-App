function ts() {
  return new Date().toISOString();
}

function log(scope, message, meta) {
  const suffix =
    meta !== undefined ? ` ${JSON.stringify(meta)}` : "";
  console.log(`[${ts()}] [${scope}] ${message}${suffix}`);
}

module.exports = { log };
