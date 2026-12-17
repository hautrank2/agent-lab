export type ChangePasswordDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export type UseChangePasswordDialogProps = ChangePasswordDialogProps;

export type ChangePasswordFormModel = {
  current_password: string;
  new_password: string;
  confirm_password: string;
};
