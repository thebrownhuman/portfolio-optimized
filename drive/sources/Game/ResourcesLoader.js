import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import * as THREE from 'three/webgpu'
import { Game } from './Game.js'

/**
 * Pictures in a web format, decoded off the main thread
 */
class ImageTextureLoader
{
    constructor()
    {
        this.loader = new THREE.ImageBitmapLoader()
        this.loader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none' })
    }

    load(_url, _onLoad, _onProgress, _onError)
    {
        this.loader.load(
            _url,
            (image) =>
            {
                const texture = new THREE.Texture(image)
                texture.colorSpace = THREE.SRGBColorSpace
                texture.flipY = false
                texture.magFilter = THREE.LinearFilter
                texture.minFilter = THREE.LinearFilter
                texture.generateMipmaps = false
                texture.needsUpdate = true
                _onLoad(texture)
            },
            _onProgress,
            _onError
        )
    }
}

export class ResourcesLoader
{
    constructor()
    {
        this.game = Game.getInstance()
        this.loaders = new Map()
        this.cache = new Map()
    }

    getLoader(_type)
    {
        if(this.loaders.has(_type))
            return this.loaders.get(_type)

        let loader = null
        
        if(_type === 'texture')
        {
            loader = new THREE.TextureLoader()
        }
        else if(_type === 'textureKtx')
        {
            loader = new KTX2Loader()
            loader.setTranscoderPath('./basis/')
            loader.detectSupport(this.game.rendering.renderer)
        }
        else if(_type === 'textureImage')
        {
            loader = new ImageTextureLoader()
        }
        else if(_type === 'draco')
        {
            loader = new DRACOLoader()
            loader.setDecoderPath('./draco/')
            loader.preload()
        }
        else if(_type === 'gltf')
        {
            const dracoLoader = this.getLoader('draco')

            const ktx2Loader = this.getLoader('textureKtx')
            
            loader = new GLTFLoader()
            loader.setDRACOLoader(dracoLoader)
            loader.setKTX2Loader(ktx2Loader)
        }

        this.loaders.set(_type, loader)

        return loader
    }

    load(_files, _progressCallback = null)
    {
        return new Promise((resolve, reject) =>
        {
            let toLoad = _files.length
            const loadedResources = {}

            // Progress
            const progress = () =>
            {
                toLoad--

                if(typeof _progressCallback === 'function')
                    _progressCallback(toLoad, _files.length)
                
                if(toLoad === 0)
                    resolve(loadedResources)
            }

            // Save
            const save = (_file, _resource) =>
            {
                // Apply modifier
                if(typeof _file[3] !== 'undefined')
                    _file[3](_resource)
                    
                // Save in resources object
                loadedResources[_file[0]] = _resource

                // Save in cache
                this.cache.set(_file[1], _resource)
            }

            // Error: one more try, then give up
            const error = (_file, _tries) =>
            {
                console.warn(`Resources > Couldn't load file ${_file[1]}`)

                if(_tries > 1)
                    reject(new Error(`Couldn't load ${_file[1]}`))
                else
                    setTimeout(() => fetchFile(_file, _tries + 1), 1000)
            }

            const fetchFile = (_file, _tries = 1) =>
            {
                this.getLoader(_file[2]).load(
                    _file[1],
                    resource => {
                        save(_file, resource)
                        progress()
                    },
                    undefined,
                    () => error(_file, _tries)
                )
            }

            // Each file
            for(const _file of _files)
            {
                // In cache
                if(this.cache.has(_file[1]))
                {
                    // Save cached file directly in resources object
                    loadedResources[_file[0]] = this.cache.get(_file[1])

                    progress()
                }

                // Not in cache
                else
                {
                    fetchFile(_file)
                }
            }
        })
    }
}