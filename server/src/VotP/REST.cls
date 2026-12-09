/// Thin HTTP layer: validate, call VotP.Store, return JSON
Class VotP.REST Extends %CSP.REST
{

Parameter CONVERTINPUTSTREAM = 1;

XData UrlMap [ XMLNamespace = "http://www.intersystems.com/urlmap" ]
{
<Routes>
<Route Url="/videos/:videoId" Method="GET" Call="GetVideo"/>
<Route Url="/videos/:videoId/rating" Method="GET" Call="GetRating"/>
<Route Url="/videos/:videoId/rating" Method="PUT" Call="PutRating"/>
<Route Url="/videos/:videoId/rating" Method="DELETE" Call="DeleteRating"/>
</Routes>
}

/// DEV ONLY. Replace with token verification before anyone else can reach the server.
ClassMethod CurrentUser() As %String
{
    quit "dev-user"
}

ClassMethod GetVideo(videoId As %String) As %Status
{
    if '..ValidId(videoId) quit ..Fail("400 Bad Request", "invalid video id")
    quit ..Send(..Video(videoId))
}

ClassMethod GetRating(videoId As %String) As %Status
{
    if '..ValidId(videoId) quit ..Fail("400 Bad Request", "invalid video id")
    set result = {}
    do ..AddScore(result, videoId)
    quit ..Send(result)
}

ClassMethod PutRating(videoId As %String) As %Status
{
    if '..ValidId(videoId) quit ..Fail("400 Bad Request", "invalid video id")
    // Requiring JSON forces a CORS preflight, so ordinary web pages cannot write
    if $zconvert($piece(%request.ContentType, ";"), "L") '= "application/json" {
        quit ..Fail("415 Unsupported Media Type", "send application/json")
    }
    try {
        set body = {}.%FromJSON(%request.Content)
        set type = body.%GetTypeOf("score")
        set score = body.%Get("score")
    } catch {
        set type = ""
    }
    if (type '= "number") || (score '= (score \ 1)) || (score < 0) || (score > 5) {
        quit ..Fail("400 Bad Request", "score must be a whole number from 0 to 5")
    }
    if $$$ISERR(##class(VotP.Store).SetRating(..CurrentUser(), videoId, score)) {
        quit ..Fail("503 Service Unavailable", "could not save")
    }
    set result = ..Video(videoId)
    do ..AddScore(result, videoId)
    quit ..Send(result)
}

ClassMethod DeleteRating(videoId As %String) As %Status
{
    if '..ValidId(videoId) quit ..Fail("400 Bad Request", "invalid video id")
    if $$$ISERR(##class(VotP.Store).DeleteRating(..CurrentUser(), videoId)) {
        quit ..Fail("503 Service Unavailable", "could not delete")
    }
    set result = ..Video(videoId)
    do ..AddScore(result, videoId)
    quit ..Send(result)
}

ClassMethod ValidId(videoId As %String) As %Boolean
{
    quit $match(videoId, "[A-Za-z0-9_-]{11}")
}

ClassMethod Video(videoId As %String) As %DynamicObject
{
    set counts = ##class(VotP.Store).GetBreakdown(videoId)
    set total = 0
    for i = 0:1:5 set total = total + counts.%Get(i)
    quit {"videoId": (videoId), "counts": (counts), "total": (total)}
}

ClassMethod AddScore(result As %DynamicObject, videoId As %String)
{
    set score = ##class(VotP.Store).GetScore(..CurrentUser(), videoId)
    do result.%Set("score", score, $select(score = "": "null", 1: "number"))
}

ClassMethod Send(result As %DynamicObject) As %Status
{
    set %response.ContentType = "application/json"
    do result.%ToJSON()
    quit $$$OK
}

ClassMethod Fail(status As %String, message As %String) As %Status
{
    set %response.Status = status
    quit ..Send({"error": (message)})
}

}
