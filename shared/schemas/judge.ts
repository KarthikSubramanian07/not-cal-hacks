import { z } from 'zod'
import { AVAILABILITY, EXPERTISE } from '../constants'
import { commonAnswersSchema, requiredNumber, requiredString } from './common'

export const judgeAnswersSchema = commonAnswersSchema.extend({
  company: requiredString().min(1, 'Required').max(120),
  role: requiredString().min(1, 'Required').max(120),
  expertise: z
    .array(z.enum(EXPERTISE), 'Pick at least one')
    .min(1, 'Pick at least one')
    .max(4, 'Four at most'),
  yearsExperience: requiredNumber()
    .int('Whole years only')
    .min(0, 'Cannot be negative')
    .max(60, 'Respectfully, no'),
  availability: z
    .array(z.enum(AVAILABILITY), 'Pick at least one shift')
    .min(1, 'Pick at least one shift'),
  // The toggle reads as "no" until it is touched, so an absent answer means no.
  judgedBefore: z.boolean().default(false),
})

export type JudgeAnswers = z.infer<typeof judgeAnswersSchema>
