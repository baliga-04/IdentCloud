import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { makeQuiz } from "@/lib/practice";

export default function Quiz({onCompare, practice}: {onCompare: (names: string[]) => void; practice: string[]}) {
  const [questions, setQuestions] = useState(() => makeQuiz(practice));
  const [answers, setAnswers] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const current = questions[index];
  const choice = answers[index];
  const correct = current?.answer.name === choice;
  const total = answers.filter((answer,i) => questions[i].answer.name === answer).length;
  const complete = index === questions.length;

  function advance() {
    if (complete) {
      setQuestions(makeQuiz(practice));
      setAnswers([]);
    }
    setIndex(complete ? 0 : index + 1);
    body.current?.scrollTo(0,0);
    heading.current?.focus({preventScroll:true});
  }
  return <>
    <h2 id="quiz-title" tabIndex={-1} ref={heading}>{complete ? "Hasil kuis" : "Kuis awan"}</h2>
    <div className="panel-body quiz-body" ref={body}>
      {complete ? <>
        <p className="quiz-score" role="status"><b>{total} dari {questions.length}</b> jawaban benar</p>
        <p>Bandingkan kembali jenis awan yang sulit dibedakan.</p>
        <ol className="quiz-review">
          {questions.map(({answer, image}, i) => <li key={answer.name}>
            <Image unoptimized src={image} alt="" width={100} height={72} />
            <div><strong>{answer.name}</strong><p className="fine">{answers[i] === answer.name ? "Benar" : "Pilihan Anda "+answers[i]}</p></div>
            {answers[i] === answer.name ? <Check aria-hidden /> :
              <button className="link-button" onClick={() => onCompare([answer.name,answers[i]])}>Bandingkan</button>}
          </li>)}
        </ol>
      </> : <div key={index}>
        <div className="quiz-count"><span>Soal {index+1} dari {questions.length}</span>
          <progress aria-label="Soal yang dijawab" max={questions.length} value={answers.length} /></div>
        <h3>Jenis awan apa yang terlihat?</h3>
        <Image unoptimized className="quiz-image" alt="Foto awan untuk diidentifikasi" width={680} height={460}
          src={current.image} />
        <details className="quiz-help">
          <summary>Petunjuk ciri awan</summary>
          <ul className="features quiz-clues">{current.answer.features.map(clue => <li key={clue}>{clue}</li>)}</ul>
        </details>
        <div className="quiz-choices">
          {current.choices.map(name => {
            const match = name === current.answer.name;
            return <button key={name} disabled={!!choice} data-state={choice ? match ? "answer" : choice === name ? "miss" : "" : ""}
              onClick={() => {
                if (choice) return;
                setAnswers([...answers,name]);
                requestAnimationFrame(() => {
                  body.current?.querySelector(".quiz-feedback")?.scrollIntoView({block:"nearest"});
                  nextButton.current?.focus({preventScroll:true});
                });
              }}>
              {name}{choice && (match ? <Check /> : choice === name && <X />)}
            </button>;
          })}
        </div>
        <div role="status" aria-atomic="true">
          {choice && <div className="quiz-feedback">
            <strong>{correct ? "Benar, ini " : "Jawaban yang tepat adalah "}{current.answer.name}.</strong>
            <p>{current.answer.description}</p>
            {!correct && <button className="link-button" onClick={() => onCompare([current.answer.name,choice])}>
              Bandingkan dengan {choice}</button>}
          </div>}
        </div>
      </div>}
    </div>
    {(complete || choice) && <div className="panel-actions">
      <button className="pill primary" ref={nextButton} onClick={advance}>
        {complete ? <><RotateCcw />Main lagi</> : <>{index+1 === questions.length ? "Lihat hasil" : "Soal berikutnya"}<ArrowRight /></>}
      </button>
    </div>}
  </>;
}
