import { convertToTexture, cos, Fn, If, Loop, mix, nodeObject, rand, sin, TWO_PI, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { Node } from 'three/webgpu'

class CheapDOFNode extends Node
{
	static get type()
	{
		return 'CheapDOFNode'
	}

	constructor(textureNode)
	{
		super('vec4')

		this.textureNode = textureNode
		this.strength = uniform(1)
		this.start = uniform(0.2)
		this.end = uniform(0.5)

		this.repeats = uniform(25)
		this.amount = uniform(0.003)
	}

	setup()
	{
		const outputNode = Fn( () =>
		{
			// Strength
			const strength = uv().y.sub(0.5).abs().smoothstep(this.start, this.end).mul(this.strength).toVar()
			const base = this.textureNode.sample(uv()).level(0).toVar()

			// Hash blur (the one of three.js), only where something gets blurred:
			// the sharp band in the middle is 40% of the picture and costs one sample instead of 26
			If(strength.greaterThan(0), () =>
			{
				const amount = strength.mul(this.amount)
				const blurred = vec3(0).toVar()

				Loop({ start: 0, end: this.repeats, type: 'float' }, ({ i }) =>
				{
					const angle = i.div(this.repeats).mul(TWO_PI)
					const distance = rand(vec2(i, uv().x.add(uv().y))).add(amount).mul(amount)
					const offset = vec2(cos(angle), sin(angle)).mul(distance)
					blurred.addAssign(this.textureNode.sample(uv().add(offset)).level(0).rgb)
				})

				base.assign(vec4(mix(base.rgb, blurred.div(this.repeats), strength), base.a))
			})

			return base
		} )()

		return outputNode
	}
}

export default CheapDOFNode

export const cheapDOF = (node) => nodeObject(new CheapDOFNode(convertToTexture(node)))