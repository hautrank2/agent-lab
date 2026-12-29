import {
  Binary,
  Braces,
  CalendarClock,
  CircleHelp,
  Fingerprint,
  Hash,
  Image,
  List,
  Shapes,
  Tag,
  ToggleLeft,
  Type,
} from "lucide-react";

import type { AgentDataSourceType } from "~/types";

import type { DataSourceTypeOptionModel, FieldKindModel } from "./type";

export const dataSourceTypesData: DataSourceTypeOptionModel[] = [
  {
    value: "mongodb",
    label: "MongoDB",
    placeholder: "mongodb://reader:password@localhost:27017/opsdesk",
    tableWord: "collection",
    databaseLabel: "Database",
    uriLabel: "Connection URI",
    uriNote: "Stored on the server only; the page never receives the password back.",
  },
  {
    value: "postgres",
    label: "PostgreSQL",
    placeholder: "postgresql://reader:password@localhost:5432/app",
    tableWord: "table",
    databaseLabel: "Database",
    uriLabel: "Connection URI",
    uriNote: "Stored on the server only; the page never receives the password back.",
  },
  {
    value: "mysql",
    label: "MySQL",
    placeholder: "mysql://reader:password@localhost:3306/app",
    tableWord: "table",
    databaseLabel: "Database",
    uriLabel: "Connection URI",
    uriNote:
      "Stored on the server only; the page never receives the password back. MySQL also covers MariaDB.",
  },
  {
    value: "huggingface",
    label: "Hugging Face",
    placeholder: "https://huggingface.co/datasets/<owner>/<name>",
    tableWord: "split",
    databaseLabel: "Config",
    uriLabel: "Dataset link",
    uriNote:
      "Public datasets only; nothing is downloaded. The agent's filters are sent to Hugging Face, which can be slow on the first filter. Keep the row limit low (5–10) for long text such as CVs.",
  },
];

/** Nhóm kiểu dữ liệu của field; lấy nhóm đầu tiên khớp nên thứ tự có ý nghĩa. */
const fieldKindsData: FieldKindModel[] = [
  { label: "Label", icon: Tag, pattern: /^(int label|enum)/ },
  // MongoDB: một field chứa nhiều kiểu, vd "int | string".
  { label: "Mixed", icon: Shapes, pattern: / \| / },
  { label: "List", icon: List, pattern: /\[\]$|^(array|list|set|vector)/ },
  { label: "Object", icon: Braces, pattern: /^(json|object$|struct|dict|hstore)/ },
  { label: "Yes / no", icon: ToggleLeft, pattern: /^bool/ },
  { label: "Date / time", icon: CalendarClock, pattern: /^(date|time|interval|year)/ },
  { label: "ID", icon: Fingerprint, pattern: /^(objectid|uuid)/ },
  {
    label: "Number",
    icon: Hash,
    pattern:
      /^(u?int|(big|small|tiny|medium)(int|serial)|serial|numeric|decimal|float|double|real|money)/,
  },
  { label: "Media", icon: Image, pattern: /^(image|audio|video)/ },
  { label: "Binary", icon: Binary, pattern: /^(bytea|bytes|bit|(var|large_)?binary)|blob$/ },
  { label: "Text", icon: Type, pattern: /char|text|string|^name$/ },
];

const otherFieldKind: FieldKindModel = { label: "Other", icon: CircleHelp, pattern: /./ };

/** Nhóm của một kiểu dữ liệu; bỏ "null" vì chỉ cho biết field có thể trống. */
export const fieldKind = (type: string) => {
  const name = type
    .toLowerCase()
    .split(" | ")
    .filter((part) => !/^(null|nonetype)$/.test(part))
    .join(" | ");
  return fieldKindsData.find(({ pattern }) => pattern.test(name)) ?? otherFieldKind;
};

/** Loại database + cách gọi "bảng" của loại đó trên giao diện. */
export const typeLabels = (type: AgentDataSourceType) => {
  const option = dataSourceTypesData.find(({ value }) => value === type);
  const tableWord = option?.tableWord ?? "table";
  return {
    option,
    tableWord,
    tableTitle: `${tableWord[0].toUpperCase()}${tableWord.slice(1)}s`,
  };
};
