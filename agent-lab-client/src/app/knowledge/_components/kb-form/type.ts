import { z } from "zod";

export const kbFormSchema = z
  .object({
    name: z.string().trim().min(1, "Required").max(120),
    description: z.string().max(2000),
    embedding_model: z.enum(["gemini-embedding-001", "bge-base-en", "minilm"]),
    chunk_size: z.number().int().min(200).max(4000),
    chunk_overlap: z.number().int().min(0).max(2000),
  })
  .refine((v) => v.chunk_overlap * 2 <= v.chunk_size, {
    path: ["chunk_overlap"],
    message: "Overlap must be at most half of chunk_size",
  });

export type KbFormValues = z.infer<typeof kbFormSchema>;

export type KbFormProps = {
  isEdit: boolean;
  defaultValues: KbFormValues;
  /** Ném Error để hiện lỗi trong form (vd lỗi từ server). */
  onSubmit: (values: KbFormValues) => Promise<void>;
};

export type KbFormDialogProps = KbFormProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export type UseKbFormProps = Pick<KbFormProps, "defaultValues" | "onSubmit">;
