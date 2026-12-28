import { expect, test } from 'bun:test'
import { saveRequestSchema } from '../src/api/schemas'

const { licenseExp, additionalDetails } = saveRequestSchema.shape

test.each(['1900-01-01', '2020-05-04', '2100-12-31'])('licenseExp accepts %s', (value) => {
  expect(licenseExp.parse(value)).toBe(value)
})

test('licenseExp sends null when blank', () => {
  expect(licenseExp.parse('')).toBeNull()
})

test.each(['0001-01-01', '1899-12-31', '2101-01-01', '05/04/2020'])('licenseExp rejects %s', (value) => {
  const result = licenseExp.safeParse(value)
  expect(result.success).toBe(false)
  expect(result.error?.issues).toHaveLength(1)
})

test('additionalDetails accepts up to 4000 characters', () => {
  expect(additionalDetails.safeParse('a'.repeat(4000)).success).toBe(true)
  expect(additionalDetails.safeParse('a'.repeat(4001)).success).toBe(false)
  expect(additionalDetails.parse('')).toBeNull()
})
