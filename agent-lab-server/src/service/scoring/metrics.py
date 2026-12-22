"""Công thức chấm của BIRD Mini-Dev, giữ đúng hành vi của script gốc để điểm so được với họ.

Nguồn: https://github.com/bird-bench/mini_dev/tree/main/evaluation
(evaluation_ex.py, evaluation_f1.py, evaluation_ves.py).
"""

import math
from statistics import fmean, pstdev


def execution_accuracy(pred: list[tuple], gold: list[tuple]) -> int:
    """EX: 1 nếu hai tập dòng bằng nhau. Bỏ qua thứ tự và dòng trùng; thứ tự cột có tính."""
    return int(set(pred) == set(gold))


def soft_f1(pred: list[tuple], gold: list[tuple]) -> float:
    """Soft F1: so dòng thứ i với dòng thứ i (sau khi bỏ dòng trùng), không xét thứ tự cột."""
    if not pred and not gold:
        return 1.0
    pred, gold = list(dict.fromkeys(pred)), list(dict.fromkeys(gold))
    tp = fp = fn = 0.0
    for pred_row, gold_row in zip(pred, gold):
        # Mọi tỉ lệ chia cho số cột của gold, kể cả phần thừa của pred.
        matched = sum(value in gold_row for value in pred_row)
        tp += matched / len(gold_row)
        fp += (len(pred_row) - matched) / len(gold_row)
        fn += sum(value not in pred_row for value in gold_row) / len(gold_row)
    fn += max(len(gold) - len(pred), 0)
    fp += max(len(pred) - len(gold), 0)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    return 2 * precision * recall / (precision + recall) if precision + recall else 0.0


def rves_reward(ratios: list[float]) -> float:
    """Mức thưởng R-VES từ các tỉ lệ thời gian gold / pred của một câu đã đúng."""
    mean, std = fmean(ratios), pstdev(ratios)
    kept = [r for r in ratios if mean - 3 * std < r < mean + 3 * std]
    ratio = fmean(kept) if kept else mean  # mọi lần bằng hệt nhau thì std = 0, không bỏ gì
    for floor, reward in ((2, 1.25), (1, 1.0), (0.5, 0.75), (0.25, 0.5)):
        if ratio >= floor:
            return reward
    return 0.25


def rves_score(rewards: list[float]) -> float:
    """Điểm R-VES (0–~112) của nhiều câu; câu sai truyền 0."""
    return fmean(math.sqrt(r) * 100 for r in rewards) if rewards else 0.0
