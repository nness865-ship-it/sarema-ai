from fastapi import APIRouter, HTTPException

from app.analysis.lessons import get_lesson, list_lessons

router = APIRouter()


@router.get("/lessons")
def get_lessons():
    return list_lessons()


@router.get("/lessons/{lesson_id}")
def get_one_lesson(lesson_id: str):
    lesson = get_lesson(lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail=f"Unknown lesson {lesson_id!r}")
    return lesson
