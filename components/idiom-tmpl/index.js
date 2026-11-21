// Compiled-framework idiom: page-as-single-template-invocation + tmpl-recursive-template-tree
// (taro; 195 occurrences in research/usage/compiled-idioms.json — taro-music base.wxml defines
// one tmpl_<level>_<nodeName> template per node type per recursion level and every page renders
// from `<template is="taro_tmpl" data="{{root:root}}"/>` over a {root:{cn:[...]}} payload).
// This fixture re-implements the shape minimally: index.wxml imports base.wxml and performs a
// single root invocation; base.wxml recurses through template dispatch driven by the node list.
// The template table is bounded to the levels the fixture data reaches (taro ships 98 such
// definitions; the mechanism under test is the re-entry, not the table size).
Component({
  data: {
    root: { cn: [] },
  },
});
