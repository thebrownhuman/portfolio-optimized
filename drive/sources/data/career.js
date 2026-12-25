// Keyed by the texture name each stone has in the model
export const stones = {
    careerHetic: [ 'KIIT', 'BTech, Computer Science' ],
    careerUzik: [ 'HighRadius', 'ARPA intern' ],
    careerImmersiveGarden: [ 'GE HealthCare', 'Software engineer intern' ],
    careerOnlineTeacher: [ 'GE HealthCare', 'Software engineer' ],
    careerFreelancer: [ 'Full-stack web apps' ],
    careerIRLTeacher: [ 'Automation', 'RPA & networks' ],
}

const FIRST_YEAR = 2022
const LENGTH = 17
const FIRST_YEAR_OFFSET = 5 // Where the first internship starts
const LAST_JOB_OFFSET = 11 // Where the current job starts

/**
 * Year shown on the stone after driving `offset` meters along the lines.
 * Null before the first dated job.
 */
export function yearAt(offset, currentYear)
{
    if(offset < FIRST_YEAR_OFFSET)
        return null

    const years = Math.max(currentYear - FIRST_YEAR, 0)
    const progress = Math.min(Math.max((offset - LAST_JOB_OFFSET) / (LENGTH - 1 - LAST_JOB_OFFSET), 0), 1)

    return FIRST_YEAR + Math.floor(progress * years)
}
