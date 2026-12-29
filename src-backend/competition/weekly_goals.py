from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.utils import timezone

from workouts.models import Workout


ACTIVITIES = {
    'foot': ('Walk', 'Run', 'TrailRun', 'VirtualRun', 'Hike', 'Snowshoe'),
    'bike': ('Ride', 'GravelRide', 'MountainBikeRide', 'VirtualRide',
             'EBikeRide', 'EMountainBikeRide', 'Handcycle', 'Velomobile'),
    'stairs': ('StairStepper',),
    'swim': ('Swim',),
}


def weekly_results(competition):
    """Calculate completion from current workouts so edits and deletions are reflected."""
    goals = list(competition.all_weekly_goals.prefetch_related('alternatives'))
    custom_weeks = {goal.week_start for goal in goals if goal.week_start is not None}
    by_sport = defaultdict(lambda: defaultdict(list))
    for goal in goals:
        options = [(goal.activity, goal.target)] + [
            (option.activity, option.target) for option in goal.alternatives.all()
        ]
        for activity, target in options:
            for sport in ACTIVITIES[activity]:
                by_sport[sport][goal.week_start].append((goal, activity, target))
    tz = timezone.get_default_timezone()
    start = timezone.make_aware(datetime.combine(competition.start_date, time.min), tz)
    end = timezone.make_aware(datetime.combine(competition.end_date + timedelta(days=1), time.min), tz)
    workouts = Workout.objects.filter(
        user__in=competition.user.all(), sport_type__in=by_sport,
        start_datetime__gte=start, start_datetime__lt=end,
    ).order_by('start_datetime', 'pk').values(
        'pk', 'user_id', 'sport_type', 'start_datetime', 'distance', 'duration'
    )
    totals = defaultdict(lambda: Decimal('0'))
    awards = defaultdict(list)
    completed = set()
    for workout in workouts.iterator(chunk_size=2000):
        day = timezone.localtime(workout['start_datetime'], tz).date()
        monday = day - timedelta(days=day.weekday())
        goal_week = monday if monday in custom_weeks else None
        for goal, activity, target in by_sport[workout['sport_type']].get(goal_week, []):
            goal_key = (workout['user_id'], monday.isoformat(), goal.pk)
            key = (*goal_key, activity)
            if activity == 'stairs':
                amount = Decimal(str(workout['duration'].total_seconds())) / Decimal(60)
            else:
                amount = (workout['distance'] or Decimal(0)) * (1000 if activity == 'swim' else 1)
            totals[key] += max(Decimal(0), amount)
            if totals[key] >= target and goal_key not in completed:
                completed.add(goal_key)
                awards[workout['pk']].append({
                    'user': workout['user_id'], 'date': day, 'goal': goal.pk,
                    'activity': activity, 'points': goal.reward_points,
                })

    weeks = []
    monday = competition.start_date - timedelta(days=competition.start_date.weekday())
    while monday <= competition.end_date:
        weeks.append({
            'key': monday.isoformat(),
            'start': max(monday, competition.start_date).isoformat(),
            'end': min(monday + timedelta(days=6), competition.end_date).isoformat(),
        })
        monday += timedelta(days=7)
    progress = defaultdict(dict)
    for (user, week, goal, activity), amount in totals.items():
        progress[str(user)].setdefault(week, {}).setdefault(str(goal), {})[activity] = str(amount)
    return weeks, dict(progress), dict(awards)
