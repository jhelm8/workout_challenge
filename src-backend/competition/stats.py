import datetime

from django.conf import settings
from django.apps import apps
from rest_framework.response import Response
from rest_framework import status

from django.db.models import Sum, Count, ExpressionWrapper, DurationField, F, Q, IntegerField
from django.db.models.functions import TruncDay, Now, ExtractDay
from django.utils import timezone


def weekly_competition_stats(competition, last_seven_days=False):
    from .weekly_goals import weekly_results
    from .serializers import WeeklyGoalSerializer, WeeklyScheduleSerializer
    from custom_user.models import CustomUser

    weeks, progress, awards = weekly_results(competition)
    today = timezone.localdate()
    users = {u['id']: u for u in CustomUser.objects.filter(my_competitions=competition)
             .values('id', 'username', 'strava_allow_follow', 'strava_athlete_id').order_by('username', 'id')}
    for user in users.values():
        if not user['strava_allow_follow']:
            user['strava_athlete_id'] = None
    totals = {user_id: 0 for user_id in users}
    series_all, series_user, weekly_points = {}, {}, {}
    if last_seven_days:
        sunday = today - datetime.timedelta(days=(today.weekday() + 1) % 7)
        monday = sunday - datetime.timedelta(days=6)
    for workout_awards in awards.values():
        for award in workout_awards:
            if last_seven_days and not monday <= award['date'] <= sunday:
                continue
            user_id, points = award['user'], award['points']
            if user_id not in totals:
                continue
            totals[user_id] += points
            week = (award['date'] - datetime.timedelta(days=award['date'].weekday())).isoformat()
            weekly_points.setdefault(week, {}).setdefault(user_id, 0)
            weekly_points[week][user_id] += points
            days_ago = (today - award['date']).days
            series_all.setdefault(days_ago, {'total': 0})['total'] += points
            series_user.setdefault(user_id, {}).setdefault(days_ago, {'total': 0})['total'] += points
    rankings = _add_rank(
        [{'workout__user__id': user_id, 'total_capped': points} for user_id, points in totals.items()],
        'total_capped', users, 'workout__user__id',
    )
    details = {
        'name': competition.name, 'owner': users.get(competition.owner_id),
        'members': list(users.values()), 'member_count': len(users),
        'active_member_count': len(progress), 'start_date': competition.start_date,
        'start_date_count': (today - competition.start_date).days,
        'end_date': competition.end_date, 'end_date_count': (today - competition.end_date).days,
        'has_teams': False, 'goals': [], 'weekly_goals_enabled': True,
        'weekly_goals': WeeklyGoalSerializer(competition.weekly_goals.all(), many=True).data,
        'weekly_schedule': WeeklyScheduleSerializer(competition.weekly_schedule, many=True).data,
    }
    return {
        'competition': details, 'users': users, 'teams': {},
        'timeseries': {'all': series_all, 'user': series_user, 'team': {}},
        'leaderboard': {'individual': rankings, 'team': []},
        'weekly': {'weeks': weeks, 'progress': progress, 'points': weekly_points, 'today': today.isoformat()},
    }


def _add_rank(data, key, enhance_dict, id_field, rank_field='rank', reverse=True):
    sorted_data = sorted(data, key=lambda x: x[key], reverse=reverse)
    rank = 0
    last_value = None
    user_lst = []
    for idx, item in enumerate(sorted_data, start=1):
        if item[key] != last_value:
            rank = idx
            last_value = item[key]
        sorted_data[idx-1] = {**item, rank_field: rank, **enhance_dict[item[id_field]]}
        enhance_dict[item[id_field]]['rank'] = rank
        enhance_dict[item[id_field]]['points'] = item[key]
        user_lst.append(item[id_field])
    for i in [i for i in enhance_dict.keys() if i not in user_lst]:
        sorted_data.append({**enhance_dict[i], rank_field: None, key: None})
        enhance_dict[i]['rank'] = None
        enhance_dict[i]['points'] = None
    return sorted_data


def get_competition_stats(competition, last_seven_days=False):
    CustomUser = apps.get_model('custom_user', 'CustomUser')
    Competition = apps.get_model('competition', 'Competition')
    Points = apps.get_model('competition', 'Points')
    Team = apps.get_model('competition', 'Team')

    # Custom query logic
    try:
        competition_obj = Competition.objects.get(id=competition)
    except Competition.DoesNotExist:
        return Response({"detail": "Competition not found."}, status=status.HTTP_404_NOT_FOUND)
    if competition_obj.weekly_goals_enabled:
        return weekly_competition_stats(competition_obj, last_seven_days)
    all_points = Points.objects.filter(Q(award__competition__id=competition) | Q(goal__competition_id=competition))

    if last_seven_days:
        today = datetime.date.today()
        last_sunday = today - datetime.timedelta(days=today.weekday() + 1) if today.weekday() != 6 else today
        monday_before = last_sunday - datetime.timedelta(days=6)
        all_points = all_points.filter(workout__start_datetime__gte=monday_before, workout__start_datetime__lt=last_sunday + datetime.timedelta(days=1))

    # For SQLite
    if settings.DATABASES.get('default', {}).get('ENGINE') == 'django.db.backends.sqlite3':
        all_points_date = (
            all_points
            .annotate(date=TruncDay('workout__start_datetime'))
            .annotate(tmp_today=TruncDay(Now()))
            .annotate(tmp_start_date=TruncDay(F('workout__start_datetime')))
            .annotate(days_ago=ExpressionWrapper((F('tmp_today') - F('tmp_start_date')) / 86_400_000_000, output_field=IntegerField()))
        )
    # For Postgres
    else:
        all_points_date = (
            all_points
            .annotate(date=TruncDay('workout__start_datetime'))
            .annotate(days_ago_duration=ExpressionWrapper(TruncDay(Now()) - TruncDay(F('workout__start_datetime')), output_field=DurationField()))
            .annotate(days_ago=ExtractDay(F('days_ago_duration')))
        )
    tmp_all = (
        all_points_date
        .values('days_ago')
        .annotate(total=Sum('points_capped'))
        .values('days_ago', 'total')
        .order_by('-days_ago')
    )
    timeseries_all = {}
    for i in tmp_all:
        days_ago = i.pop('days_ago')
        timeseries_all[days_ago] = i

    tmp_user = (
        all_points_date
        .values('days_ago', 'workout__user__id')
        .annotate(total=Sum('points_capped'))
        .order_by('-days_ago')
    )
    timeseries_user = {}
    for i in tmp_user:
        user_id = i.pop('workout__user__id')
        days_ago = i.pop('days_ago')
        if user_id not in timeseries_user:
            timeseries_user[user_id] = {}
        timeseries_user[user_id][days_ago] = i

    tmp_team = (
        all_points_date
        .values('days_ago', 'workout__user__my_teams')
        .annotate(total=Sum('points_capped'))
        .order_by('-days_ago')
    )
    timeseries_team = {}
    for i in tmp_team:
        team_id = i.pop('workout__user__my_teams')
        days_ago = i.pop('days_ago')
        if team_id not in timeseries_team:
            timeseries_team[team_id] = {}
        timeseries_team[team_id][days_ago] = i

    # Get user data
    user_dict = {i['id']: i for i in CustomUser.objects.filter(my_competitions=competition).values('id', 'username', 'strava_allow_follow', 'strava_athlete_id').order_by('username', 'id')}
    for key, value in user_dict.items():
        if value['strava_allow_follow'] is False:
            value['strava_athlete_id'] = None

    # Get user rankings
    leaderboard_user = (
        all_points
        .values('workout__user__id')
        .annotate(total_capped=Sum('points_capped'))
        .order_by('-total_capped')
    )
    leaderboard_user = _add_rank(leaderboard_user, key="total_capped", enhance_dict=user_dict, id_field='workout__user__id')
    leaderboard_user_dict = {i['id']: i for i in leaderboard_user}

    # Get team data
    team_dict = {i.id: {'id': i.id, 'name': i.name, 'members': [leaderboard_user_dict.get(i.id, {'id': i.id, 'username': 'ERROR', 'total_capped': None}) for i in i.user.all()]} for i in Team.objects.filter(competition=competition).prefetch_related('user')}
    for key, value in team_dict.items():
        value['active_member_count'] = sum(1 for i in value.get('members', []) if i.get('total_capped', 0) is not None and i.get('total_capped', 0) > 0)
        value['member_count'] = len(value.get('members', []))

    # Get team rankings
    leaderboard_team = (
        all_points
        .values('workout__user__my_teams__id')
        .annotate(total_capped=Sum('points_capped'))
        .order_by('-total_capped')
    )
    leaderboard_team = [{**i, 'total_capped': i['total_capped'] / max(1, team_dict[i['workout__user__my_teams__id']]['active_member_count'])} for i in leaderboard_team if i['workout__user__my_teams__id'] in team_dict]
    leaderboard_team = _add_rank(leaderboard_team, key="total_capped", enhance_dict=team_dict, id_field='workout__user__my_teams__id')
    team_dict = {i['id']: i for i in leaderboard_team}

    competition_details = {
        'name': competition_obj.name,
        'owner': user_dict.get(competition_obj.owner.pk, {'id': competition_obj.owner.pk, 'username': 'ERROR', 'total_capped': None}),
        'members': [user_dict.get(i, {'id': i, 'username': 'ERROR', 'total_capped': None}) for i in list(competition_obj.user.all().values_list('pk', flat=True))],
        'member_count': competition_obj.user.all().count(),
        'active_member_count': len(timeseries_user),
        'start_date': competition_obj.start_date,
        'start_date_count': (datetime.date.today() - competition_obj.start_date).days,
        'end_date': competition_obj.end_date,
        'end_date_count': (datetime.date.today() - competition_obj.end_date).days,
        'has_teams': competition_obj.has_teams,
        'goals': list(competition_obj.activitygoal_set.all().values()),  # list, not a QuerySet - this dict gets cached
    }

    response_obj = {
        'competition': competition_details,
        'users': user_dict,
        'teams': team_dict,
        'timeseries': {
            'all': timeseries_all,
            'user': timeseries_user,
            'team': timeseries_team,
        },
        'leaderboard': {
            'team': leaderboard_team,
            'individual': leaderboard_user,
        }
    }
    return response_obj
