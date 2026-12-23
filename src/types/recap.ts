import { z } from "zod";

export const SeasonIdSchema = z.enum(["xuan", "ha", "thu", "dong"]);
export const VehicleTypeSchema = z.enum(["xe-may", "o-to"]);
export const OutfitTypeSchema = z.enum(["ao-dai", "co-phuc", "ao-ba-ba"]);
export const CardFrameSchema = z.enum([
  "nang-som",
  "son-mai",
  "gom-men-lam",
  "tho-cam",
]);
export const CalligraphyWordSchema = z.enum(["An", "Lộc", "Vững", "Đủ"]);

export const MomentSchema = z.object({
  id: z.string().min(1),
  imageUrl: z.string().min(1),
  caption: z.string().max(240).default(""),
  takenAt: z.iso.datetime({ offset: true }),
  sender: z.string().max(60).optional(),
  trendTag: z.string().max(40).optional(),
});

export const ChapterSchema = z.object({
  id: SeasonIdSchema,
  title: z.string().min(1).max(80),
  subtitle: z.string().max(220),
  moments: z.array(MomentSchema).max(5000),
});

export const RecapDataSchema = z.object({
  ownerName: z.string().min(1, { error: "Vui lòng nhập tên" }).max(50),
  vehicle: VehicleTypeSchema.default("xe-may"),
  outfit: OutfitTypeSchema.default("ao-dai"),
  cardFrame: CardFrameSchema.default("nang-som"),
  calligraphyWord: CalligraphyWordSchema.default("An"),
  introMessage: z.string().min(1).max(300),
  newYearWish: z.string().min(1).max(600),
  lockWishUntilNYE: z.boolean().default(false),
  enableTrend2026: z.boolean().default(true),
  chapters: z.array(ChapterSchema).length(4),
});

export type SeasonId = z.infer<typeof SeasonIdSchema>;
export type VehicleType = z.infer<typeof VehicleTypeSchema>;
export type OutfitType = z.infer<typeof OutfitTypeSchema>;
export type CardFrame = z.infer<typeof CardFrameSchema>;
export type CalligraphyWord = z.infer<typeof CalligraphyWordSchema>;
export type Moment = z.infer<typeof MomentSchema>;
export type Chapter = z.infer<typeof ChapterSchema>;
export type RecapData = z.infer<typeof RecapDataSchema>;
