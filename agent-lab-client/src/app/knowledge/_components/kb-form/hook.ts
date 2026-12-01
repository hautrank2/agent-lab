import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { kbFormSchema, type KbFormValues, type UseKbFormProps } from "./type";

export const useKbForm = ({ defaultValues, onSubmit }: UseKbFormProps) => {
  const form = useForm<KbFormValues>({
    resolver: zodResolver(kbFormSchema),
    defaultValues,
  });
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (values: KbFormValues) => {
    setSubmitError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  /** Đổi model / cách chia chunk của kho đã có tài liệu → mọi tài liệu xử lý lại. */
  // useWatch trả kiểu deep-partial, nhưng mọi field đều có defaultValues nên luôn đủ.
  const values = { ...defaultValues, ...useWatch({ control: form.control }) } as KbFormValues;
  const reprocess =
    values.embedding_model !== defaultValues.embedding_model ||
    values.chunk_size !== defaultValues.chunk_size ||
    values.chunk_overlap !== defaultValues.chunk_overlap;

  return {
    form,
    values,
    reprocess,
    submitError,
    handleSubmit,
    isSubmitting: form.formState.isSubmitting,
  };
};
