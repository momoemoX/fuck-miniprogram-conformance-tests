// Input constants for the image-info cases. Cases consume these so mutations
// have a repo-side surface.
module.exports = {
  // image.info-local — the packaged fixture PNG; documented getImageInfo fields are
  // width, height, path (and type/orientation per contract). Dimensions measured from
  // the actual file: 60x30.
  localImage: "/fixtures/visual-sample.png",
  localImageWidth: 60,
  localImageHeight: 30,

  // image.compress-local — documented compressImage: src, quality (0-100, default 80),
  // compressedWidth/compressedHeight. The compressed result must be a valid image whose
  // dimensions respect the requested bound (relational, never absolute bytes).
  compressSrc: "/fixtures/visual-sample.png",
  compressQuality: 40,
};
