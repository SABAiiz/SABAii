// Small versions of the existing public photos and their blur placeholders.
const photos = {
  "board": [
    "assets/previews/board.785a55d02e.webp",
    "data:image/webp;base64,UklGRkIAAABXRUJQVlA4IDYAAADwAQCdASoQAAoAA8BgJZQCdAEO0uFDBsAA+SxjfT0Ud6Yn6UrnIpl4VkI8t4J8N6lIUpnwAAA="
  ],
  "notes": [
    "assets/previews/notes.ca6a900c26.webp",
    "data:image/webp;base64,UklGRkwAAABXRUJQVlA4IEAAAACwAQCdASoQAAwAA8BgJQAASwhqXQMAAPoORFeV5KaEOtU8fthtKaG0R1My4l6D2IFpeve0sHKK1R2kX/uK2gAA"
  ],
  "sticky": [
    "assets/previews/sticky.c2acd3635f.webp",
    "data:image/webp;base64,UklGRlAAAABXRUJQVlA4IEQAAAAQAgCdASoQAAsAA8BgJQBOgCGvU+lHrNSAAP4zDJE/wpj40BOmsa/QNaXlA6HGaOUb4+sn7trN1nddr4ePrdRfkbAAAA=="
  ],
  "lesson": [
    "assets/previews/lesson.c0f2592e64.webp",
    "data:image/webp;base64,UklGRkIAAABXRUJQVlA4IDYAAADwAQCdASoQAAsABABoJQBWABxLODFwBAAAuxhKMjGmicW0tKCQdg5ZsytljS7GLEfgs4eAAAA="
  ],
  "science": [
    "assets/previews/science.73b742412c.webp",
    "data:image/webp;base64,UklGRm4AAABXRUJQVlA4IGIAAADwAQCdASoQABAABABoJZgCdAD1dCdQycAA/odYtnVGI13tY1f9sDdQ7+cRpNmbYmp47KplOyY1Qi6Y/gPoDlLrfjN/8N0ZHyL7b/pS75r+OlrEPCDqURSzbg2vp87UccAAAA=="
  ],
  "angles": [
    "assets/previews/angles.935a7bfdc8.webp",
    "data:image/webp;base64,UklGRkgAAABXRUJQVlA4IDwAAAAwAgCdASoQABAABABoJaQAArCvvWbjrYLgAAD+t6dTjJEFYyQyxJK0pbqVOAyhUzL+oDgftAyA0+HAAAA="
  ],
  "pens": [
    "assets/previews/pens.0bc9b6d438.webp",
    "data:image/webp;base64,UklGRlAAAABXRUJQVlA4IEQAAACwAQCdASoQABAABABoJagCdABZ2RQAAP7TnXjnMcXoS97Xs4bxyQJAPYaKO5nWExFcw2btyclA2TdZYhTosHklhgAAAA=="
  ]
};

export const previewSrc = name => photos[name][0];
export const previewBlur = name => `url("${photos[name][1]}")`;
export const previewBackground = name => `url("${previewSrc(name)}"), ${previewBlur(name)}`;
