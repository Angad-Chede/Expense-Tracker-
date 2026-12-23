import { Link } from "react-router-dom";
import { LuArrowLeft } from "react-icons/lu";

export default function PageWrapper({ children }) {
  return (
    <main className="subpage">
      <Link className="back" to="/">
        <LuArrowLeft /> Dashboard
      </Link>
      {children}
    </main>
  );
}
