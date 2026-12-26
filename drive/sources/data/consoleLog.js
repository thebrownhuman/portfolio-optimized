import * as THREE from 'three/webgpu'

const text = `
╔═ Shivansh Mishra ═════╗
║ Thank you for visiting my résumé, you sneaky developer!
║ If you are curious about the stack and how it is built, here’s everything you need to know.
╚═══════════════════════╝

╔═ Socials ═════════════╗
║ Mail      ⇒ thebrownhuman@gmail.com
║ Website   ⇒ https://shivanshmishra.com
║ GitHub    ⇒ https://github.com/thebrownhuman
║ LinkedIn  ⇒ https://www.linkedin.com/in/shivanshmishra-dev/
║ X         ⇒ https://x.com/thebrownhuman
║ Instagram ⇒ https://www.instagram.com/thebrownhuman/
╚═══════════════════════╝

╔═ Folio 2025 ══════════╗
║ This world is built on folio-2025, the portfolio of Bruno Simon (https://bruno-simon.com).
║ He shares the code and the models under the MIT license. Thank you!
║ https://github.com/brunosimon/folio-2025
╚═══════════════════════╝

╔═ Debug ═══════════════╗
║ You can access the debug mode by adding #debug at the end of the URL and reloading.
║ Press [V] to toggle the free camera.
╚═══════════════════════╝

╔═ Three.js ════════════╗
║ Three.js is the library that renders this 3D world (release: ${THREE.REVISION})
║ https://threejs.org/
║ It was created by mr.doob (https://x.com/mrdoob, https://github.com/mrdoob),
║ followed by hundreds of awesome developers,
║ one of which being Sunag (https://x.com/sea3dformat, https://github.com/sunag) who added TSL,
║ enabling the use of both WebGL and WebGPU.
╚═══════════════════════╝

╔═ Musics ══════════════╗
║ The music was made for Bruno’s portfolio by the awesome Kounine, under CC0 license.
║ https://linktr.ee/Kounine
╚═══════════════════════╝

╔═ Some more links ═════╗
║ Rapier (Physics library)  ⇒ https://rapier.rs/
║ Howler.js (Audio library) ⇒ https://howlerjs.com/
║ Amatic SC (Fonts)         ⇒ https://fonts.google.com/specimen/Amatic+SC
║ Nunito (Fonts)            ⇒ https://fonts.google.com/specimen/Nunito
║ Baloo 2 (3D letters)      ⇒ https://fonts.google.com/specimen/Baloo+2
╚═══════════════════════╝
`
let finalText = ''
let finalStyles = []
const stylesSet = {
    letter: 'color: #ffffff; font: 400 1em monospace;',
    pipe: 'color: #D66FFF; font: 400 1em monospace;',
}
let currentStyle = null
for(let i = 0; i < text.length; i++)
{
    const char = text[i]

    const style = char.match(/[╔║═╗╚╝╔╝]/) ? 'pipe' : 'letter'
    if(style !== currentStyle)
    {
        currentStyle = style
        finalText += '%c'

        finalStyles.push(stylesSet[currentStyle])
    }
    finalText += char
}

export default [finalText, ...finalStyles]