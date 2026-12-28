/** The sorted, unique {names} a string expects str() to fill in. */
exports.getPlaceholders = function(text) {
  var found = (text.match(/\{(.+?)\}/g) || []).map(function(match) {
    return match.slice(1, -1);
  });
  return found.filter(function(name, i) {
    return found.indexOf(name) === i;
  }).sort();
};
