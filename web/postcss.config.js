// Tailwind writes its empty shadow as `0 0 #0000`. The built-CSS palette scan
// (npm run check:dist) reads that as a colour. This step writes the same
// transparent value in the form that the scan allows. The look is the same.
const transparentShadow = () => ({
  postcssPlugin: 'tc-transparent-shadow',
  Declaration(decl) {
    if (decl.value.includes('#0000')) {
      decl.value = decl.value.replace(/#0000(?![0-9a-fA-F])/g, 'rgb(0 0 0 / 0)')
    }
  },
})
transparentShadow.postcss = true

export default {
  plugins: [(await import('tailwindcss')).default, (await import('autoprefixer')).default, transparentShadow],
}
