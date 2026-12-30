"use client";

import {
  Braces,
  ChevronsUpDown,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";

import { ChangePasswordDialog } from "~/app/_components/change-password-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { apiDocsUrlData } from "~/data/api";
import { cn } from "~/lib/utils";
import { useAccountMenu } from "./hook";
import type { AccountMenuProps } from "./type";

const themeOptionsData = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Tài khoản ở chân sidebar: trạng thái server hiện sẵn, mọi thao tác nằm trong menu. */
export const AccountMenu = ({ collapsed }: AccountMenuProps) => {
  const {
    username,
    theme,
    setTheme,
    database,
    changingPassword,
    setChangingPassword,
    signingOut,
    signOut,
  } = useAccountMenu();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account: ${username}. ${database.label}`}
          title={database.error ?? undefined}
          className={cn(
            "studio-account-menu flex w-full items-center gap-2.5 rounded-md p-2 text-left transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-primary data-[state=open]:bg-foreground/5",
            collapsed && "lg:w-auto lg:p-1",
          )}
        >
          <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-primary-container text-sm font-semibold text-on-primary-container uppercase">
            {username.charAt(0)}
            <span
              className={cn(
                "studio-db-status absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-sidebar",
                database.state === "on" && "bg-emerald-500",
                database.state === "off" && "bg-amber-500",
                database.state === "checking" &&
                  "animate-pulse bg-muted-foreground",
              )}
            />
          </span>
          <span
            className={cn(
              "grid min-w-0 flex-1 leading-tight",
              collapsed && "lg:hidden",
            )}
          >
            <span className="truncate text-sm font-medium text-foreground">
              {username}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {database.label}
            </span>
          </span>
          <ChevronsUpDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground",
              collapsed && "lg:hidden",
            )}
          />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side="top"
          align="start"
          sideOffset={8}
          className="studio-account-menu-content w-58 p-1.5 shadow-elevation-2"
        >
          <DropdownMenuLabel className="grid gap-0.5 font-normal">
            <span className="truncate font-medium">{username}</span>
            <span className="text-xs break-words text-muted-foreground">
              {database.label}
              {database.vectorSearch && ` · ${database.vectorSearch}`}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup
            value={theme}
            aria-label="Theme"
            className="studio-account-theme grid grid-cols-3 gap-1 py-0.5"
          >
            {themeOptionsData.map(({ value, label, icon: Icon }) => (
              <DropdownMenuRadioItem
                key={value}
                value={value}
                onSelect={(event) => {
                  // Giữ menu mở để thấy ngay theme vừa chọn.
                  event.preventDefault();
                  setTheme(value);
                }}
                className="flex-col gap-1 px-1 py-2 text-xs data-[state=checked]:bg-primary-container data-[state=checked]:text-on-primary-container [&>span:first-child]:hidden"
              >
                <Icon />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href={apiDocsUrlData} target="_blank" rel="noreferrer">
              <Braces />
              API docs
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setChangingPassword(true)}>
            <KeyRound />
            Change password
          </DropdownMenuItem>
          <DropdownMenuItem disabled={signingOut} onSelect={signOut}>
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ChangePasswordDialog
        open={changingPassword}
        onOpenChange={setChangingPassword}
      />
    </>
  );
};
