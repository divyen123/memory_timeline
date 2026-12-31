import "./PhotoPrint.css";

export default function PhotoPrint({moment}){
  return (
    <>
      <img src={moment.image} alt="" draggable="false" width="504" height="504" />
      <span className="photo-print-caption">
        {moment.title}
        {moment.favorite && (
          <svg viewBox="0 0 27 26" aria-hidden="true">
            <path d="M13 23C11 19 1 11 2 6C3 0 10 3 13 11C17 2 24 -1 25 5C26 11 19 18 13 23Z" />
          </svg>
        )}
      </span>
    </>
  );
}
