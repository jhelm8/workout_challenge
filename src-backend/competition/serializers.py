from rest_framework import serializers
from django.db import transaction
from decimal import Decimal
from custom_user.models import CustomUser
from .models import Competition, ActivityGoal, Team, Points, WeeklyGoal, WeeklyGoalAlternative


class WeeklyGoalAlternativeSerializer(serializers.ModelSerializer):
    target = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))

    class Meta:
        model = WeeklyGoalAlternative
        fields = ['activity', 'target']


class WeeklyGoalSerializer(serializers.ModelSerializer):
    target = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))
    reward_points = serializers.IntegerField(min_value=1, max_value=1000000)
    alternatives = WeeklyGoalAlternativeSerializer(many=True, required=False)

    class Meta:
        model = WeeklyGoal
        fields = ['id', 'activity', 'target', 'reward_points', 'alternatives']
        read_only_fields = ['id']


def create_weekly_goals(competition, goals):
    for data in goals:
        data = dict(data)
        alternatives = data.pop('alternatives', [])
        goal = WeeklyGoal.objects.create(competition=competition, **data)
        WeeklyGoalAlternative.objects.bulk_create([
            WeeklyGoalAlternative(goal=goal, **alternative) for alternative in alternatives
        ])


class CompetitionSerializer(serializers.ModelSerializer):
    owner = serializers.PrimaryKeyRelatedField(
        queryset=CustomUser.objects.all(),
        required=False
    )
    user_info = serializers.SerializerMethodField()
    weekly_goals_enabled = serializers.BooleanField(required=False)
    weekly_goals = WeeklyGoalSerializer(many=True, required=False)

    class Meta:
        model = Competition
        fields = ['id', 'owner', 'user', 'user_info', 'name', 'start_date', 'start_date_fmt', 'start_date_epoch', 'end_date', 'end_date_fmt', 'end_date_epoch', 'has_teams', 'organizer_assigns_teams', 'join_code', 'weekly_goals_enabled', 'weekly_goals']
        read_only_fields = ['join_code', 'user', 'user_info']

    def validate(self, attrs):
        was_weekly = self.instance is not None and self.instance.weekly_goals_enabled
        if was_weekly and attrs.get('weekly_goals_enabled') is False:
            raise serializers.ValidationError('Weekly challenges cannot be switched back to the original scoring.')
        converting = self.instance is not None and not was_weekly and attrs.get('weekly_goals_enabled') is True
        weekly = self.instance is None or was_weekly or converting
        goals = attrs.get('weekly_goals')
        if weekly:
            if attrs.get('has_teams') or attrs.get('organizer_assigns_teams'):
                raise serializers.ValidationError('Weekly challenges are individual only.')
            if goals is None and (self.instance is None or converting):
                raise serializers.ValidationError({'weekly_goals': 'Add at least one weekly goal.'})
            if goals is not None:
                if any(not {'activity', 'target', 'reward_points'} <= goal.keys() for goal in goals):
                    raise serializers.ValidationError({'weekly_goals': 'Each goal needs an activity, target, and points.'})
                if not 1 <= len(goals) <= 10:
                    raise serializers.ValidationError({'weekly_goals': 'Choose one to ten weekly goals.'})
                for goal in goals:
                    alternatives = goal.get('alternatives', [])
                    if any(not {'activity', 'target'} <= option.keys() for option in alternatives):
                        raise serializers.ValidationError({'weekly_goals': 'Each alternative needs an activity and target.'})
                    activities = [goal['activity']] + [option['activity'] for option in alternatives]
                    if len(set(activities)) != len(activities):
                        raise serializers.ValidationError({'weekly_goals': 'Use each activity only once within a goal.'})
        elif goals is not None:
            raise serializers.ValidationError({'weekly_goals': 'This challenge uses the original activity goals.'})
        start = attrs.get('start_date', getattr(self.instance, 'start_date', None))
        end = attrs.get('end_date', getattr(self.instance, 'end_date', None))
        if start and end and end < start:
            raise serializers.ValidationError({'end_date': 'End date must be on or after the start date.'})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        goals = validated_data.pop('weekly_goals')
        competition = super().create({**validated_data, 'weekly_goals_enabled': True,
                                      'has_teams': False, 'organizer_assigns_teams': False})
        create_weekly_goals(competition, goals)
        return competition

    @transaction.atomic
    def update(self, instance, validated_data):
        goals = validated_data.pop('weekly_goals', None)
        if validated_data.get('weekly_goals_enabled'):
            validated_data.update(has_teams=False, organizer_assigns_teams=False)
        instance = super().update(instance, validated_data)
        if goals is not None:
            instance.weekly_goals.all().delete()
            create_weekly_goals(instance, goals)
        return instance

    def get_user_info(self, obj):
        # Assuming `obj.user` is a ManyToMany or related manager
        users = obj.user.all().order_by('username') if hasattr(obj.user, 'all') else [obj.user]
        return [{'id': u.id, 'username': u.username} for u in users]


class TeamSerializer(serializers.ModelSerializer):
    user_info = serializers.SerializerMethodField()
    my = serializers.SerializerMethodField()

    class Meta:
        model = Team
        fields = ['id', 'name', 'competition', 'user', 'user_info', 'my']
        read_only_fields = ['user', 'user_info', 'my']

    def validate_competition(self, value):
        # A goal/team must stay in its competition - the owner check only covers the competition it is in now
        if self.instance is not None and value != self.instance.competition:
            raise serializers.ValidationError("The competition cannot be changed.")
        return value

    def get_user_info(self, obj):
        # Assuming `obj.user` is a ManyToMany or related manager
        users = obj.user.all().order_by('username') if hasattr(obj.user, 'all') else [obj.user]
        return [{'id': u.id, 'username': u.username} for u in users]

    def get_my(self, obj):
        # if it is the user's team
        request = self.context.get('request')
        if request and hasattr(request, "user"):
            return obj.user.filter(id=request.user.id).exists()
        return False


class ActivityGoalSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActivityGoal
        fields = '__all__'
        read_only_fields = []

    def validate_competition(self, value):
        # A goal/team must stay in its competition - the owner check only covers the competition it is in now
        if self.instance is not None and value != self.instance.competition:
            raise serializers.ValidationError("The competition cannot be changed.")
        return value


class PointsSerializer(serializers.ModelSerializer):
    class Meta:
        model = Points
        fields = ['id', 'goal', 'award', 'workout', 'points_raw', 'points_capped']
        read_only_fields = []
