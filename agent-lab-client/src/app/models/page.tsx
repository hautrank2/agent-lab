import type { Metadata } from "next";

import { ModelList } from "./_components/model-list";

export const metadata: Metadata = {
  title: "Models",
};

const ModelsPage = () => (
  <div className="studio-models-page mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 sm:px-8">
    <ModelList />
  </div>
);

export default ModelsPage;
