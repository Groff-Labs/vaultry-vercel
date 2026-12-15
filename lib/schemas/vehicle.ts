import { z } from 'zod';

/**
 * What the model proposes for a vehicle, usually from a photo of its VIN
 * plate, dashboard VIN tag or door-jamb sticker. Field names match
 * Vaultry's vehicle detail fields. When a whole VIN is readable, the enrich
 * step decodes it through Vaultry's NHTSA lookup and the decode replaces
 * what the model read for year, make, model and the rest.
 */
export const VehicleProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "1967 Ford Mustang"'),
  vin: z
    .string()
    .nullable()
    .describe('The vehicle identification number exactly as printed: 17 letters and digits for vehicles from 1981 on. Null when none is fully readable; never guess or complete a partial VIN.'),
  make: z.string().describe('Manufacturer, e.g. "Ford". If it is not printed, give the make you can tell from the vehicle or the VIN and list this field in `inferred`.'),
  model: z.string().describe('Model, e.g. "Mustang". If it cannot be told from the photo, give your best reading and list this field in `inferred`.'),
  year: z.number().int().nullable().describe('Model year'),
  bodyStyle: z.string().nullable().describe('Body style, e.g. "Coupe", "Sedan", "Pickup"'),
  engine: z.string().nullable().describe('Engine as printed or known, e.g. "289 V8"'),
  drivetrain: z.string().nullable().describe('RWD, FWD, AWD or 4WD, only when printed or certain'),
  transmission: z.string().nullable().describe('Transmission, only when printed or certain'),
  exteriorColor: z.string().nullable().describe('Paint color, or the paint code printed on a door-jamb sticker'),
  mileage: z.number().int().min(0).nullable().describe('Odometer reading, only when an odometer is in the photo'),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from knowledge rather than read in the photo'),
});

export type VehicleProposal = z.infer<typeof VehicleProposalSchema>;
