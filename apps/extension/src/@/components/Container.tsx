import { FC } from 'react';

interface ContainerProps {
  children: React.ReactNode;
}

const Container: FC<ContainerProps> = ({ children }) => {
  // Capped at the popup's height so the part below the header can shrink and
  // scroll rather than be cut off: Chrome shows at most 600px of a popup.
  return <div className="flex flex-col w-[386px] max-h-[600px] px-6 py-3 overflow-y-hidden">{children}</div>;
};

export default Container;
