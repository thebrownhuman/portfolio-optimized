const skills = {
    'Python': 'python',
    'JavaScript': 'javascript',
    'TypeScript': 'typescript',
    'Java': 'java',
    'React': 'react',
    'Next.js': 'next',
    'Node.js': 'node',
    'Express': 'express',
    'MongoDB': 'mongodb',
    'MySQL': 'mysql',
    'AWS': 'aws',
}

export default Object.entries(skills).map(([ title, file ]) => ({
    title,
    url: 'https://shivanshmishra.com/about',
    image: `${file}.webp`,
    imageMini: `${file}-mini.webp`,
}))
