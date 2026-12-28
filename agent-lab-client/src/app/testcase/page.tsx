import { redirect } from "next/navigation";

/** Testcase được liệt kê theo bộ đề ở `/dataset/:id`; ở đây chỉ còn trang chi tiết `/testcase/:id`. */
const TestcasePage = () => redirect("/dataset");

export default TestcasePage;
