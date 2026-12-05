// Host for the WXS setStyle path of cases/rpx-tokenizer.js. The inner view carries a
// change:probe observer whose WXS handler calls ComponentDescriptor.setStyle with rpx
// values (documented to be supported), so the same rpx tokenizer can be observed on the
// runtime style-setter path instead of a parsed stylesheet.
Component({
  properties: {
    step: {
      type: Number,
      value: 1,
    },
  },
});
